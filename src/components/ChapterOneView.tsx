import React, { useState, useRef } from 'react';
import { ChapterOneData } from '../data/chapterStructure';
import { OCCUPATIONS } from '../data/personaOptions';
import { User, Briefcase, Camera, ArrowRight, ChevronDown, Check, Calendar, Heart, ChevronLeft, AlertCircle } from 'lucide-react';
import { telemetryTracker } from '../utils/telemetryTracker';
import { compressImages } from '../utils/imageCompress';
import { ImageUploader } from './ImageUploader';
import { normalizeAge } from '../utils/age';
import { MAX_DOSSIER_IMAGES } from '../../shared/dossierLimits';
import { validateNickname } from '../utils/nickname';

interface ChapterOneViewProps {
  initialData: ChapterOneData;
  onNext: (data: ChapterOneData) => void | Promise<void>;
  onBack?: () => void;
}

export const ChapterOneView: React.FC<ChapterOneViewProps> = ({ initialData, onNext, onBack }) => {
  const [nickname, setNickname] = useState(initialData?.nickname || '');
  const [gender, setGender] = useState(initialData?.gender || '');
  const [occupation, setOccupation] = useState(initialData?.occupation || '');
  const [avatarUrls, setAvatarUrls] = useState<string[]>(
    initialData?.avatarUrls ?? (initialData?.avatarUrl ? [initialData.avatarUrl] : [])
  );
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isCompressing, setIsCompressing] = useState(false);
  const [age, setAge] = useState(initialData?.age || '');
  const [maritalStatus, setMaritalStatus] = useState(initialData?.maritalStatus || '未婚');
  const [hasBoyfriend, setHasBoyfriend] = useState<string | undefined>(
    initialData?.maritalStatus === '已婚' ? undefined : (initialData?.hasBoyfriend || '单身')
  );
  const [surfaceTrait, setSurfaceTrait] = useState(initialData?.surfaceTrait || '');
  const [innerDesire, setInnerDesire] = useState(initialData?.innerDesire || '');

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isAgeDropdownOpen, setIsAgeDropdownOpen] = useState(false);
  const [formError, setFormError] = useState('');
  // 昵称走字段级内联校验；图片/保存类错误仍用顶部提示。
  const [nicknameTouched, setNicknameTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const nicknameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const startTimeRef = useRef<number>(Date.now());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  // ChapterOneView is a single-page form — fields are always editable (no lock state).
  // Kept as a constant to satisfy existing disabled={isLocked} references.
  const isLocked = false;

  const MAX_IMAGES = MAX_DOSSIER_IMAGES;

  // 字段级校验：与服务端 nicknameSchema 一致（min 2 且禁止 aa/11 全重复字符）
  const nicknameError = validateNickname(nickname);
  const showNicknameError = Boolean(nicknameError) && (nicknameTouched || submitAttempted);

  // 多图上传 + 浏览器压缩
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    if (avatarUrls.length + files.length > MAX_IMAGES) {
      setFormError(`最多上传 ${MAX_IMAGES} 张照片`);
      return;
    }

    setIsCompressing(true);
    setFormError('');
    try {
      const compressed = await compressImages(files);
      // 先算出新索引再分别更新：避免在 setState updater 内部调用另一个 setState
      // （StrictMode 下 updater 会执行两次，嵌套副作用会重复触发）。
      const nextIndex = avatarUrls.length + compressed.length - 1;
      setAvatarUrls((prev) => [...prev, ...compressed]);
      setActiveImageIndex(Math.max(0, nextIndex));
    } catch (err) {
      setFormError('图片处理失败：' + (err instanceof Error ? err.message : '未知错误'));
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = (index: number) => {
    const updated = avatarUrls.filter((_, i) => i !== index);
    setAvatarUrls(updated);
    setActiveImageIndex((prevIdx) => {
      if (updated.length === 0) return 0;
      if (index <= prevIdx) return Math.max(0, prevIdx - 1);
      return prevIdx;
    });
  };

  const handleSwitchImage = (dir: 'prev' | 'next') => {
    setActiveImageIndex((prev) => {
      if (dir === 'prev') return (prev - 1 + avatarUrls.length) % avatarUrls.length;
      return (prev + 1) % avatarUrls.length;
    });
  };

  // 行为遥测：按输入前后长度差估算击键/退格次数，供后端脱敏聚合（犹豫度/修改率）
  const trackFieldChange = (fieldId: string, label: string, prev: string, next: string) => {
    telemetryTracker.setActiveField(fieldId, label);
    const deleted = Math.max(0, prev.length - next.length);
    const added = Math.max(0, next.length - prev.length);
    for (let i = 0; i < deleted; i++) {
      telemetryTracker.recordKeystroke('Backspace', fieldId, label);
    }
    for (let i = 0; i < added; i++) {
      telemetryTracker.recordKeystroke('input', fieldId, label);
    }
  };

  const handleSubmit = async () => {
    if (submittingRef.current) return;

    setSubmitAttempted(true);
    // 字段级校验：就地提示 + 聚焦，不再把原因丢到顶部横幅让用户自己找
    if (nicknameError) {
      nicknameInputRef.current?.focus();
      return;
    }

    setFormError('');
    const durationSeconds = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await onNext({
        nickname: nickname.trim(),
        gender: gender.trim(),
        occupation: occupation.trim(),
        avatarUrls,
        avatarUrl: avatarUrls[0] || '',
        personaTrait: surfaceTrait.trim(),
        age: normalizeAge(age),
        maritalStatus,
        hasBoyfriend: maritalStatus === '已婚' ? undefined : hasBoyfriend,
        surfaceTrait: surfaceTrait.trim(),
        innerDesire: innerDesire.trim(),
        durationSeconds,
      });
    } catch (err) {
      setFormError('保存失败，请稍后重试');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="ie-page animate-fade-in">
      <div className="glass-card glass-card-glow overflow-hidden px-5 py-7 sm:px-7">
        {/* Top Back Navigation */}
        {onBack && (
          <div className="mb-3.5">
            <button type="button" onClick={onBack} className="ie-back-btn">
              <ChevronLeft size={16} />
              <span>返回</span>
            </button>
          </div>
        )}

        {/* Chapter Badge Container */}
        <div className="mb-4 flex flex-nowrap items-center gap-2.5">
          <span className="badge whitespace-nowrap shrink-0">假面档案 · 表里设定</span>
          <span className="truncate whitespace-nowrap text-[0.82rem] text-[var(--text-muted)]">
            个人属性与身份档案
          </span>
        </div>

        {/* 主标题：表里假面档案 */}
        <h2 className="text-gradient mb-1.5 text-[1.55rem] font-extrabold">
          表里假面档案
        </h2>
        <p className="mb-6 text-[0.85rem] leading-relaxed text-[var(--text-secondary)]">
          登记你的身份档案与人前形象。名称或代号为必填项，其余均可选填。
        </p>

        {formError && (
          <div className="ie-alert-error mb-5">
            ⚠️ {formError}
          </div>
        )}

        {/* 1. 最上方：名称或昵称 (必填) */}
        <div className="relative z-10 mb-6">
          <label htmlFor="chapter1-nickname" className="ie-label ie-label--prominent">
            <User size={17} color="var(--accent-rose)" />
            <span>名称或昵称：</span>
            <span className="ie-label-hint--required">(必填 · 优先填写以解锁后文)</span>
          </label>

          <input
            id="chapter1-nickname"
            ref={nicknameInputRef}
            type="text"
            placeholder="请输入你的名称或代号 (必填项)"
            maxLength={20}
            value={nickname}
            aria-invalid={showNicknameError}
            aria-describedby={showNicknameError ? 'chapter1-nickname-error' : undefined}
            onBlur={() => setNicknameTouched(true)}
            onChange={(e) => {
              trackFieldChange('nickname', '名称或昵称', nickname, e.target.value);
              setNickname(e.target.value);
            }}
            className={`ie-input ie-input--prominent${
              showNicknameError ? ' ie-input--invalid' : (!nickname.trim() ? ' ie-input--glow-empty' : '')
            }`}
          />
          {showNicknameError && (
            <div id="chapter1-nickname-error" role="alert" className="ie-field-error">
              <AlertCircle size={13} className="shrink-0" />
              <span>{nicknameError}</span>
            </div>
          )}
        </div>

        {/* 下半部分表单区域 */}
        <div className="relative w-full">
          <div>
            {/* 2. 职业 (可选) */}
            <div className="relative mb-5">
              <label className="ie-label">
                <Briefcase size={16} color="var(--accent-rose)" />
                <span>职业：</span>
                <span className="ie-label-hint">(可选)</span>
              </label>

              <div className="relative flex w-full items-center">
                <input
                  type="text"
                  placeholder="手填或点击右侧选择（如：教师、学生、设计师）"
                  maxLength={40}
                  value={occupation}
                  onChange={(e) => {
                    trackFieldChange('occupation', '职业', occupation, e.target.value);
                    setOccupation(e.target.value);
                  }}
                  className="ie-input ie-input--with-addon-lg"
                />

                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="ie-input-addon-btn"
                >
                  <span>快捷选择</span>
                  <ChevronDown
                    size={12}
                    style={{ transform: isDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
                  />
                </button>
              </div>

              {/* 下拉浮层 */}
              {isDropdownOpen && !isLocked && (
                <div className="ie-dropdown ie-dropdown--right animate-fade-in">
                  {OCCUPATIONS.map((occ) => {
                    const isSelected = occupation === occ.label;
                    return (
                      <button
                        key={occ.id}
                        type="button"
                        data-selected={isSelected}
                        className="ie-dropdown-item"
                        onClick={() => {
                          telemetryTracker.recordOptionChange('职业', occupation, occ.label);
                          setOccupation(occ.label);
                          setIsDropdownOpen(false);
                        }}
                      >
                        <span>{occ.label}</span>
                        {isSelected && <Check size={13} color="var(--accent-rose)" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. 性别 (可选) */}
            <div className="mb-5">
              <label className="ie-label">
                <User size={16} color="var(--accent-rose)" />
                <span>性别：</span>
                <span className="ie-label-hint">(可选)</span>
              </label>
              <div className="flex w-full gap-2">
                {[
                  { label: '女', value: '女' },
                  { label: '男', value: '男' },
                  { label: '保密', value: '保密' },
                ].map((opt) => {
                  const isSelected = gender === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-selected={isSelected}
                      className="ie-choice-btn"
                      onClick={() => {
                        const nextVal = isSelected ? '' : opt.value;
                        trackFieldChange('gender', '性别', gender, nextVal);
                        setGender(nextVal);
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 年龄 & 感情状态 (可选) */}
            <div className="ie-form-grid mb-5">
              {/* 年龄 */}
              <div className="relative">
                <label className="ie-label">
                  <Calendar size={16} color="var(--accent-rose)" />
                  <span>年龄：</span>
                  <span className="ie-label-hint">(可选)</span>
                </label>
                <div className="relative flex w-full items-center">
                  <input
                    type="text"
                    readOnly
                    placeholder="点击选择年龄"
                    value={age ? `${age} 岁` : ''}
                    onClick={() => setIsAgeDropdownOpen(!isAgeDropdownOpen)}
                    className="ie-input ie-input--with-addon-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setIsAgeDropdownOpen(!isAgeDropdownOpen)}
                    className="ie-input-addon-btn"
                  >
                    <span>选择</span>
                    <ChevronDown
                      size={12}
                      style={{ transform: isAgeDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
                    />
                  </button>
                </div>

                {/* 年龄下拉浮层 */}
                {isAgeDropdownOpen && (
                  <div className="ie-dropdown ie-dropdown--left animate-fade-in">
                    {Array.from({ length: 53 }, (_, i) => 18 + i).map((a) => {
                      const isSelected = age === String(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          data-selected={isSelected}
                          className="ie-dropdown-item"
                          onClick={() => {
                            trackFieldChange('age', '年龄', age, String(a));
                            setAge(String(a));
                            setIsAgeDropdownOpen(false);
                          }}
                        >
                          <span>{a} 岁</span>
                          {isSelected && <Check size={13} color="var(--accent-rose)" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 感情状态 */}
              <div>
                <label className="ie-label">
                  <Heart size={16} color="var(--accent-rose)" />
                  <span>感情状态：</span>
                  <span className="ie-label-hint">(可选)</span>
                </label>
                <div className="flex w-full gap-2">
                  {[
                    { label: '单身', marital: '未婚', boyfriend: '单身' },
                    { label: '恋爱中', marital: '未婚', boyfriend: '恋爱中' },
                    { label: '已婚', marital: '已婚', boyfriend: undefined },
                  ].map((opt) => {
                    const isSelected = maritalStatus === opt.marital && (opt.marital === '已婚' || hasBoyfriend === opt.boyfriend);
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        data-selected={isSelected}
                        className="ie-choice-btn"
                        onClick={() => {
                          trackFieldChange('relationshipStatus', '感情状态', `${maritalStatus}-${hasBoyfriend}`, `${opt.marital}-${opt.boyfriend}`);
                          setMaritalStatus(opt.marital);
                          setHasBoyfriend(opt.boyfriend);
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 上传照片（多张 + 浏览器压缩 + 自由切换） */}
            <div className="mb-6">
              <label className="ie-label">
                <Camera size={16} color="var(--accent-rose)" />
                <span>面具骨相录入：</span>
                <span className="ie-label-hint--accent">
                  (用于生成 3D 绝密灵魂卡 · 支持 1~{MAX_IMAGES} 张)
                </span>
              </label>

              <ImageUploader
                avatarUrls={avatarUrls}
                activeImageIndex={activeImageIndex}
                isCompressing={isCompressing}
                isLocked={isLocked}
                maxImages={MAX_IMAGES}
                onUpload={handleImageUpload}
                onRemove={handleRemoveImage}
                onSelectIndex={setActiveImageIndex}
                onSwitch={handleSwitchImage}
              />
            </div>

            {/* 其他可选个人特质区 */}
            <div className="ie-panel mb-7">
              <div className="mb-3.5 text-[0.85rem] font-semibold text-[var(--accent-rose)]">
                表里反差与性格观察 (可选填)：
              </div>

              <div className="mb-4">
                <label className="mb-1.5 block text-[0.82rem] text-[var(--text-secondary)]">
                  “大家眼中的我（人前社交形象）”：
                </label>
                <input
                  type="text"
                  placeholder="例如：乖乖女、端庄淑女、高冷精英、严谨规矩"
                  maxLength={120}
                  value={surfaceTrait}
                  onChange={(e) => {
                    trackFieldChange('surfaceTrait', '人前社交形象', surfaceTrait, e.target.value);
                    setSurfaceTrait(e.target.value);
                  }}
                  disabled={isLocked}
                  className="ie-input py-2.5 px-3.5"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[0.82rem] text-[var(--accent-rose)]">
                  “独立一人时我内心的潜意识渴望”：
                </label>
                <textarea
                  placeholder="例如：渴望打破日常规则枷锁，体验一次被动臣服与信任反差..."
                  maxLength={500}
                  value={innerDesire}
                  onChange={(e) => {
                    trackFieldChange('innerDesire', '潜意识渴望', innerDesire, e.target.value);
                    setInnerDesire(e.target.value);
                  }}
                  disabled={isLocked}
                  className="ie-textarea ie-textarea--accent"
                />
              </div>
            </div>

            {/* 提交按钮 */}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSubmit}
                className="btn-glow shrink-0 whitespace-nowrap px-9 py-3 text-[0.9rem] disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span>{isSubmitting ? '正在保存...' : '保存并前往题库'}</span>
                {!isSubmitting && <ArrowRight size={16} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
