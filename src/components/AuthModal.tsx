import React, { useState, useEffect } from 'react';
import {
  X, User, Lock, LogIn, UserPlus,
  Eye, EyeOff, KeyRound, ChevronLeft, AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { getOrCreateDeviceId, evaluatePasswordStrength } from '../utils/deviceId';
import { apiPost, ApiError } from '../utils/api';
import type { DossierSummaryContract } from '../../shared/apiContracts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: { id: string; email: string } | null;
  onLoginSuccess: (user: { id: string; email: string }, latestDossier?: DossierSummaryContract) => void;
  onLogout: () => void;
  onRestoreDossier?: (summary: DossierSummaryContract) => void;
  initialMode?: boolean;
  /** 已登录态点击"继续使用"时触发（通常导航到题库选择页）。未传则退化为 onClose。 */
  onContinue?: () => void;
  /** 打开时直接进入的子面板（用于从个人页跳到修改密码/注销）。 */
  initialPanel?: Panel;
}

type Panel = 'main' | 'change_password' | 'delete_account';

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onLoginSuccess,
  onLogout,
  onRestoreDossier,
  initialMode = false,
  onContinue,
  initialPanel = 'main',
}) => {
  const [isRegisterMode, setIsRegisterMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // 已登录态：子面板
  const [panel, setPanel] = useState<Panel>('main');
  // 登录/注册刚成功 — 显示成功提示而非立即切换到已登录面板（避免瞬时闪现"继续使用"）
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  // 修改密码表单
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  // 注销账号：邮箱确认
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);

  // 弹窗打开时同步模式 (登录/注册) 与初始面板
  useEffect(() => {
    if (isOpen) {
      setIsRegisterMode(initialMode);
      setErrorMsg('');
      setSuccessMsg('');
      setJustLoggedIn(false);
      setPanel(initialPanel);
    } else {
      // 关闭时清空敏感字段
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setDeleteConfirmEmail('');
      setShowPassword(false);
      setShowOld(false);
      setShowNew(false);
      setShowConfirm(false);
    }
  }, [isOpen, initialMode, initialPanel]);

  // 切换用户时重置 panel
  useEffect(() => {
    if (!user) {
      setPanel('main');
    }
  }, [user]);

  if (!isOpen) return null;

  const passwordStrength = evaluatePasswordStrength(password);
  const newPasswordStrength = evaluatePasswordStrength(newPassword);

  const handleGenerateQuickAccount = () => {
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const newUsername = `echo_user_${randomSuffix}`;
    setEmail(newUsername);
    navigator.clipboard.writeText(newUsername).catch(() => {});
    setSuccessMsg('已自动为您生成随机账号并复制到剪贴板，请设置您的密码。');
    setErrorMsg('');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!email.trim()) {
      setErrorMsg('请填写账号名');
      return;
    }

    if (password.length < 8) {
      setErrorMsg('密码至少需要 8 位（字母+数字）');
      return;
    }

    setLoading(true);
    const endpoint = isRegisterMode ? '/api/auth/register' : '/api/auth/login';
    const deviceId = getOrCreateDeviceId();

    try {
      const { data } = await apiPost<{ success: boolean; user?: { id: string; email: string }; message?: string; latestDossier?: DossierSummaryContract }>(
        endpoint,
        { email: email.trim(), password: password.trim() },
        { headers: { 'X-Device-Id': deviceId } }
      );
      if (data.success && data.user) {
        setSuccessMsg(data.message || (isRegisterMode ? '注册成功！' : '登录成功！'));
        setJustLoggedIn(true);
        onLoginSuccess(data.user, data.latestDossier);

        if (data.latestDossier && onRestoreDossier) {
          // 轻量摘要直接回传：解锁基础信息/标记已完成即可，报告全文按需拉取
          onRestoreDossier(data.latestDossier);
        }

        setTimeout(() => {
          onClose();
        }, 800);
      } else {
        setErrorMsg(data.message || '请求失败，请重试');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : '网络请求异常，请检查后端服务是否启动');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!oldPassword || !newPassword || !confirmPassword) {
      setErrorMsg('请填写全部密码字段');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('新密码至少需要 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('两次输入的新密码不一致');
      return;
    }
    if (oldPassword === newPassword) {
      setErrorMsg('新密码不能与旧密码相同');
      return;
    }

    setPwLoading(true);
    try {
      const { data } = await apiPost<{ success: boolean; message?: string }>(
        '/api/auth/change-password',
        { oldPassword, newPassword, confirmPassword },
        { onUnauthorized: () => { setErrorMsg('登录已失效，请重新登录'); onLogout(); } }
      );
      if (data.success) {
        setSuccessMsg(data.message || '密码修改成功');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          setPanel('main');
          setSuccessMsg('');
        }, 1500);
      } else {
        setErrorMsg(data.message || '修改失败');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : '网络请求异常');
    } finally {
      setPwLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!deleteConfirmEmail.trim()) {
      setErrorMsg('请输入账号名以确认注销');
      return;
    }
    if (deleteConfirmEmail.trim().toLowerCase() !== user?.email) {
      setErrorMsg('邮箱不匹配，已拒绝注销');
      return;
    }

    setDeleteLoading(true);
    try {
      const { data } = await apiPost<{ success: boolean; message?: string }>(
        '/api/auth/delete-account',
        { confirmEmail: deleteConfirmEmail.trim() },
        { onUnauthorized: () => { setErrorMsg('登录已失效，请重新登录'); onLogout(); } }
      );
      if (data.success) {
        setSuccessMsg(data.message || '账号已注销');
        setTimeout(() => {
          onLogout();
          onClose();
        }, 1200);
      } else {
        setErrorMsg(data.message || '注销失败');
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : '网络请求异常');
    } finally {
      setDeleteLoading(false);
    }
  };

  // 退出登录：父组件 (Header) 已封装后端 /logout 调用 + 前端状态清空 + 关闭弹窗
  // AuthModal 这里直接调用 props.onLogout 即可，避免重复请求

  // ============ 已登录态：修改密码子面板 ============
  const renderChangePasswordPanel = () => (
    <form onSubmit={handleChangePassword}>
      <button
        type="button"
        onClick={() => { setPanel('main'); setErrorMsg(''); setSuccessMsg(''); }}
        className="ie-back-btn mb-3 px-0"
      >
        <ChevronLeft size={14} />
        <span>返回个人中心</span>
      </button>

      <div className="mb-4 flex items-center gap-2.5">
        <KeyRound size={20} color="var(--accent-rose)" />
        <h3 className="text-gradient text-[1.2rem] font-bold">修改密码</h3>
      </div>
      <p className="mb-4.5 text-[0.78rem] leading-relaxed text-[var(--text-muted)]">
        修改成功后，<b className="text-[var(--accent-rose)]">其他设备的登录态将立即失效</b>，当前设备保持登录。
      </p>

      {errorMsg && <div className={ERROR_BOX_CLASS}>{errorMsg}</div>}
      {successMsg && <div className={SUCCESS_BOX_CLASS}>{successMsg}</div>}

      <PasswordField
        label="旧密码"
        value={oldPassword}
        onChange={setOldPassword}
        show={showOld}
        onToggle={() => setShowOld(!showOld)}
        autocomplete="current-password"
        placeholder="请输入当前密码"
      />
      <PasswordField
        label="新密码"
        value={newPassword}
        onChange={setNewPassword}
        show={showNew}
        onToggle={() => setShowNew(!showNew)}
        autocomplete="new-password"
        placeholder="至少 8 位，含字母与数字"
        strength={newPasswordStrength}
      />
      <PasswordField
        label="确认新密码"
        value={confirmPassword}
        onChange={setConfirmPassword}
        show={showConfirm}
        onToggle={() => setShowConfirm(!showConfirm)}
        autocomplete="new-password"
        placeholder="再次输入新密码"
      />

      <button
        type="submit"
        disabled={pwLoading}
        className="btn-glow mt-1.5 w-full py-2.5 text-[0.88rem] disabled:opacity-70"
      >
        {pwLoading ? '处理中...' : '确认修改'}
      </button>
    </form>
  );

  // ============ 已登录态：注销账号子面板 ============
  const renderDeleteAccountPanel = () => (
    <form onSubmit={handleDeleteAccount}>
      <button
        type="button"
        onClick={() => { setPanel('main'); setErrorMsg(''); setSuccessMsg(''); setDeleteConfirmEmail(''); }}
        className="ie-back-btn mb-3 px-0"
      >
        <ChevronLeft size={14} />
        <span>返回个人中心</span>
      </button>

      <div className="mb-4 flex items-center gap-2.5">
        <AlertTriangle size={20} color="#fb923c" />
        <h3 className="text-[1.2rem] font-bold text-[#fb923c]">注销账号</h3>
      </div>

      <div className="mb-4 rounded-xl border border-[#fb923c]/30 bg-[#fb923c]/8 px-4 py-3.5">
        <ul className="m-0 pl-4 text-[0.78rem] leading-[1.7] text-[var(--text-secondary)]">
          <li>账号注销后，您将无法再使用该账号登录系统；</li>
          <li>注销完成后，我们会停止为该账号提供服务，相关信息将按产品规则妥善处理。</li>
        </ul>
      </div>

      {errorMsg && <div className={ERROR_BOX_CLASS}>{errorMsg}</div>}
      {successMsg && <div className={SUCCESS_BOX_CLASS}>{successMsg}</div>}

      <label className="mb-1.5 flex items-center gap-1.5 text-[0.82rem] text-[var(--text-secondary)]">
        <User size={14} color="#fb923c" />
        <span>请输入您的账号名以确认：</span>
      </label>
      <input
        type="text"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={user?.email ?? ''}
        value={deleteConfirmEmail}
        onChange={(e) => setDeleteConfirmEmail(e.target.value)}
        className="ie-input rounded-[10px] border-[#fb923c] px-3.5 py-2.5 text-white focus:border-[#fb923c]"
      />

      <button
        type="submit"
        disabled={deleteLoading}
        className="mt-4 w-full cursor-pointer rounded-[10px] border-0 bg-gradient-to-br from-[#ef4444] to-[#fb923c] py-2.5 text-[0.88rem] font-semibold text-white shadow-[0_6px_20px_rgba(239,68,68,0.35)] transition-opacity hover:opacity-92 disabled:cursor-wait disabled:opacity-70"
      >
        {deleteLoading ? '处理中...' : '我已了解，确认注销'}
      </button>
    </form>
  );

  // ============ 已登录态：主面板（精简 — 仅账号 + 继续使用） ============
  const renderLoggedInMain = () => (
    <div>
      <div className="mb-5 flex items-center gap-2.5">
        <User size={22} color="var(--accent-rose)" />
        <h3 className="text-gradient text-[1.25rem] font-bold">
          已登录
        </h3>
      </div>

      <div className="mb-5 rounded-xl border border-[#e6b8a2]/20 bg-[#d4968a]/6 p-4">
        <div className="mb-1 text-[0.74rem] text-[var(--text-muted)]">当前账号</div>
        <div className="break-all text-[0.96rem] font-semibold text-white">
          {user?.email}
        </div>
      </div>

      <button
        onClick={() => { onContinue?.(); onClose(); }}
        className="btn-glow w-full py-2.5 text-[0.9rem]"
      >
        <span>继续使用</span>
      </button>
    </div>
  );

  // ============ 未登录态：登录/注册表单 ============
  const renderAuthForm = () => (
    <form onSubmit={handleSubmit}>
      <div className="mb-1.5 flex items-center gap-2.5">
        {isRegisterMode ? <UserPlus size={20} color="var(--accent-rose)" /> : <LogIn size={20} color="var(--accent-rose)" />}
        <h3 className="text-gradient text-[1.25rem] font-bold">
          {isRegisterMode ? '注册新账号' : '登录《镜界自白》'}
        </h3>
      </div>

      <p className="mb-5 text-[0.8rem] leading-relaxed text-[var(--text-secondary)]">
        {isRegisterMode
          ? '无需真实邮箱验证，填入唯一账号名即可注册并登录。'
          : '登录后可自动恢复您上一次生成的专属私密诊断卷宗。'}
      </p>

      {errorMsg && <div className={ERROR_BOX_CLASS}>{errorMsg}</div>}
      {successMsg && <div className={SUCCESS_BOX_CLASS}>{successMsg}</div>}

      {/* Account Field */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between">
          <label className="m-0 flex items-center gap-1.5 text-[0.82rem] text-[var(--text-secondary)]">
            <User size={14} color="var(--accent-rose)" />
            <span>账号名：</span>
          </label>
          {isRegisterMode && (
            <button
              type="button"
              onClick={handleGenerateQuickAccount}
              className="cursor-pointer border-0 bg-transparent p-0 text-[0.75rem] text-[var(--accent-rose)] underline hover:opacity-80"
            >
              一键生成随机账号
            </button>
          )}
        </div>
        <input
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={isRegisterMode ? '例如：my_secret_account' : '请输入您的账号名'}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="ie-input rounded-[10px] border-[#e6b8a2]/30 px-3.5 py-2.5 text-white"
        />
      </div>

      {/* Password Field */}
      <div className="mb-5.5">
        <div className="mb-1.5 flex items-center justify-between">
          <label className="flex items-center gap-1.5 text-[0.82rem] text-[var(--text-secondary)]">
            <Lock size={14} color="var(--accent-magenta)" />
            <span>设置密码：</span>
          </label>
          {password.length > 0 && (
            <span className="text-[0.72rem] font-semibold" style={{ color: passwordStrength.color }}>
              {passwordStrength.label}
            </span>
          )}
        </div>
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
            placeholder="请输入密码（至少 8 位，含字母与数字）"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="ie-input rounded-[10px] py-2.5 pl-3.5 pr-10 text-white"
            style={password.length > 0 ? { borderColor: passwordStrength.color } : undefined}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? '隐藏密码' : '显示密码'}
            className="absolute right-2 top-1/2 flex -translate-y-1/2 cursor-pointer items-center border-0 bg-transparent p-2.5 text-[var(--text-muted)] transition-colors hover:text-white"
          >
            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="btn-glow mb-4 w-full py-2.5 text-[0.9rem] disabled:opacity-70"
      >
        <span>{loading ? '处理中...' : isRegisterMode ? '立即注册并登录' : '登 录'}</span>
      </button>

      <div className="text-center">
        <button
          type="button"
          onClick={() => {
            setIsRegisterMode(!isRegisterMode);
            setErrorMsg('');
            setSuccessMsg('');
            setShowPassword(false);
          }}
          className="cursor-pointer border-0 bg-transparent text-[0.82rem] text-[var(--accent-rose)] underline hover:opacity-80"
        >
          {isRegisterMode ? '已有账号？直接登录' : '没有账号？直接注册一个'}
        </button>
      </div>
    </form>
  );

  return (
    <div className="animate-fade-in fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="glass-card relative max-h-[90vh] w-full max-w-[440px] overflow-y-auto border border-[#e6b8a2]/30 px-6 py-7 shadow-[0_16px_48px_rgba(0,0,0,0.8),0_0_30px_rgba(223,192,138,0.25)]">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-2 cursor-pointer border-0 bg-transparent p-1 text-[var(--text-secondary)] transition-colors hover:text-white"
        >
          <X size={18} />
        </button>

        {/* Modal Content */}
        {justLoggedIn ? (
          <div className="px-4 py-8 text-center">
            <div className="mb-4 inline-flex size-14 items-center justify-center rounded-full border-2 border-[#22c55e]/30 bg-[#22c55e]/12">
              <CheckCircle2 size={28} color="#22c55e" />
            </div>
            <p className="text-[1rem] font-semibold text-[#22c55e]">
              {successMsg || '操作成功'}
            </p>
            <p className="mt-1 text-[0.78rem] text-[var(--text-muted)]">
              正在进入...
            </p>
          </div>
        ) : user ? (
          panel === 'change_password' ? renderChangePasswordPanel()
          : panel === 'delete_account' ? renderDeleteAccountPanel()
          : renderLoggedInMain()
        ) : (
          renderAuthForm()
        )}
      </div>
    </div>
  );
};

// ============ 复用小组件 ============

const PasswordField: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  autocomplete: string;
  placeholder?: string;
  strength?: { label: string; color: string };
}> = ({ label, value, onChange, show, onToggle, autocomplete, placeholder, strength }) => (
  <div className="mb-3.5">
    <div className="mb-1.5 flex items-center justify-between">
      <label className="flex items-center gap-1.5 text-[0.82rem] text-[var(--text-secondary)]">
        <Lock size={14} color="var(--accent-magenta)" />
        <span>{label}：</span>
      </label>
      {strength && value.length > 0 && (
        <span className="text-[0.72rem] font-semibold" style={{ color: strength.color }}>{strength.label}</span>
      )}
    </div>
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        autoComplete={autocomplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="ie-input rounded-[10px] border-[#e6b8a2]/30 py-2.5 pl-3.5 pr-10 text-white"
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? '隐藏密码' : '显示密码'}
        className="absolute right-2 top-1/2 flex -translate-y-1/2 cursor-pointer items-center border-0 bg-transparent p-2.5 text-[var(--text-muted)] transition-colors hover:text-white"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  </div>
);

// ============ 样式常量 ============

const ERROR_BOX_CLASS =
  'mb-4 rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/15 px-3 py-2 text-[0.8rem] text-[#f87171]';

const SUCCESS_BOX_CLASS =
  'mb-4 rounded-lg border border-[#4ade80]/30 bg-[#4ade80]/15 px-3 py-2 text-[0.8rem] text-[#4ade80]';
