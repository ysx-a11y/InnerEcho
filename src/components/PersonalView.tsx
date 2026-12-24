import React, { useEffect, useState, useCallback } from 'react';
import {
  User, Briefcase, Heart, Sparkles, Edit3, ChevronLeft, ChevronRight,
  KeyRound, LogOut, Trash2, Mail, Image as ImageIcon, ChevronRight as Chevron,
  FileText, Clock, Calendar, Shield, Loader2, LogIn, Layers,
} from 'lucide-react';
import { ChapterOneData } from '../data/chapterStructure';
import { apiGet } from '../utils/api';
import type { DossierSummaryContract } from '../../shared/apiContracts';
import { PersonalCardDeck } from './personal/PersonalCardDeck';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'refreshing' | 'error';

interface PersonalViewProps {
  data: ChapterOneData;
  onEdit?: () => void;
  user?: { id: string; email: string } | null;
  onLogout?: () => void;
  onChangePassword?: () => void;
  onDeleteAccount?: () => void;
  onViewDossier?: (dossier: DossierSummaryContract) => void;
  onSessionExpired: () => void;
  onLoginClick?: () => void;
  onStartQuiz?: () => void;
}

interface UserStatsPayload {
  userId: string;
  email: string;
  nickname: string | null;
  avatarUrls: string[];
  dossierCount: number;
  lastDossierAt: string | null;
  createdAt: string;
}

function formatTime(iso: string | null): string {
  if (!iso) return '暂无';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '暂无';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  } catch {
    return '暂无';
  }
}

export const PersonalView: React.FC<PersonalViewProps> = ({
  data,
  onEdit,
  user,
  onLogout,
  onChangePassword,
  onDeleteAccount,
  onViewDossier,
  onSessionExpired,
  onLoginClick,
  onStartQuiz,
}) => {
  const [photoIndex, setPhotoIndex] = React.useState(0);
  const photos = data.avatarUrls ?? (data.avatarUrl ? [data.avatarUrl] : []);

  const [stats, setStats] = useState<UserStatsPayload | null>(null);
  const [statsStatus, setStatsStatus] = useState<LoadStatus>('idle');
  const [statsError, setStatsError] = useState<string | null>(null);

  const [dossiers, setDossiers] = useState<DossierSummaryContract[]>([]);
  const [dossiersStatus, setDossiersStatus] = useState<LoadStatus>('idle');
  const [dossiersError, setDossiersError] = useState<string | null>(null);
  const [dossierViewMode, setDossierViewMode] = useState<'deck' | 'list'>('list');

  const statsAbortControllerRef = React.useRef<AbortController | null>(null);
  const dossiersAbortControllerRef = React.useRef<AbortController | null>(null);

  const loadStats = useCallback(async () => {
    if (!user) return;

    statsAbortControllerRef.current?.abort();
    const controller = new AbortController();
    statsAbortControllerRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 10_000);

    setStatsError(null);
    setStatsStatus(stats ? 'refreshing' : 'loading');

    try {
      const { data: resData } = await apiGet<{ success: boolean; stats?: UserStatsPayload; message?: string }>('/api/auth/stats', {
        signal: controller.signal,
        onUnauthorized: onSessionExpired,
      });

      if (statsAbortControllerRef.current !== controller) return;

      if (resData?.success && resData.stats) {
        setStats(resData.stats);
        setStatsStatus('ready');
      } else {
        throw new Error(resData?.message || '获取数据失败');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (statsAbortControllerRef.current !== controller) return;
      console.error('Failed to load stats:', err);
      setStatsError(err instanceof Error ? err.message : '加载统计数据失败');
      setStatsStatus('error');
    } finally {
      clearTimeout(timeoutId);
    }
  }, [user, stats, onSessionExpired]);

  const loadDossiers = useCallback(async () => {
    if (!user) return;

    dossiersAbortControllerRef.current?.abort();
    const controller = new AbortController();
    dossiersAbortControllerRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 10_000);

    setDossiersError(null);
    setDossiersStatus(dossiers.length > 0 ? 'refreshing' : 'loading');

    try {
      const { data: resData } = await apiGet<{ success: boolean; dossiers?: DossierSummaryContract[]; message?: string }>('/api/dossiers', {
        signal: controller.signal,
        onUnauthorized: onSessionExpired,
      });

      if (dossiersAbortControllerRef.current !== controller) return;

      if (resData?.success && resData.dossiers) {
        setDossiers(resData.dossiers);
        setDossiersStatus('ready');
      } else {
        throw new Error(resData?.message || '获取卷宗失败');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (dossiersAbortControllerRef.current !== controller) return;
      console.error('Failed to load dossiers:', err);
      setDossiersError(err instanceof Error ? err.message : '加载历史卷宗失败');
      setDossiersStatus('error');
    } finally {
      clearTimeout(timeoutId);
    }
  }, [user, dossiers, onSessionExpired]);

  useEffect(() => {
    setStats(null);
    setDossiers([]);
    setStatsError(null);
    setDossiersError(null);
    setStatsStatus('idle');
    setDossiersStatus('idle');

    if (user) {
      loadStats();
      loadDossiers();
    }

    return () => {
      statsAbortControllerRef.current?.abort();
      dossiersAbortControllerRef.current?.abort();
    };
  }, [user?.id]);

  const switchPhoto = (dir: 'prev' | 'next') => {
    if (photos.length <= 1) return;
    setPhotoIndex((prev) => dir === 'prev' ? (prev - 1 + photos.length) % photos.length : (prev + 1) % photos.length);
  };

  const displayName = user
    ? (stats?.nickname || data.nickname || user.email.split('@')[0])
    : (data.nickname || '访客');
  const avatar = stats?.avatarUrls?.[0] || photos[photoIndex];

  return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '1rem 0.9rem 4rem' }} className="animate-fade-in">
      {/* ============ 1. 个人资料头部（高定水晶名片卡） ============ */}
      <div
        className="glass-card portal-hero-card"
        style={{
          background:
            'linear-gradient(135deg, rgba(223, 192, 138, 0.14) 0%, rgba(196, 190, 202, 0.1) 48%, rgba(18, 16, 20, 0.85) 100%)',
          border: '1px solid rgba(208, 168, 142, 0.34)',
          borderRadius: 20,
          padding: '1.25rem 1.2rem',
          marginBottom: '0.68rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.95rem',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: -32,
            right: -24,
            width: 130,
            height: 130,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(208, 168, 142, 0.24) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
        {/* 头像 */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          {avatar ? (
            <img
              src={avatar}
              alt="头像"
              style={{
                width: 64, height: 64, borderRadius: '50%', objectFit: 'cover',
                border: '2px solid rgba(208, 168, 142, 0.5)',
                boxShadow: '0 4px 18px rgba(223, 192, 138, 0.28)',
              }}
            />
          ) : (
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'linear-gradient(135deg, rgba(208, 168, 142, 0.22), rgba(196, 190, 202, 0.18))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '2px solid rgba(208, 168, 142, 0.38)',
              boxShadow: '0 0 18px rgba(208, 168, 142, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.25)',
            }}>
              <User size={26} color="var(--accent-rose)" />
            </div>
          )}
          {user && (
            <div
              className="absolute -bottom-px -right-px size-[18px] rounded-full border-[2.5px] border-[#0b0a0d] bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.5)]"
              title="已登录"
            />
          )}
        </div>

        {/* 名称 + 邮箱 */}
        <div className="relative min-w-0 flex-1">
          <div className="break-words text-[1.12rem] font-extrabold text-white">
            {displayName}
          </div>
          {user && (
            <div className="mt-0.5 flex items-center gap-1 break-all text-[0.74rem] text-[var(--text-secondary)] opacity-85">
              <Mail size={11} color="var(--accent-rose)" /> {user.email}
            </div>
          )}
          {data.occupation && (
            <div className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#d0b892]/30 bg-[#d0b892]/14 px-2 py-px text-[0.73rem] text-[#e6d3b3]">
              <Briefcase size={10} color="var(--accent-purple)" /> {data.occupation}
            </div>
          )}
        </div>

        {/* 编辑按钮 */}
        {onEdit && (
          <button
            onClick={onEdit}
            className="relative flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#dfc08a]/38 bg-[#dfc08a]/12 px-3 py-1.5 text-[0.73rem] font-bold text-[#f0dfc0] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition-colors hover:bg-[#dfc08a]/22"
          >
            <Edit3 size={12} /> 编辑
          </button>
        )}
      </div>

      {/* ============ 2. 数据统计（三栏紧凑） ============ */}
      {user && (
        <>
          <div className="mb-2.5 grid grid-cols-3 gap-2">
            <StatCell
              icon={<FileText size={14} color="var(--accent-rose)" />}
              label="卷宗"
              value={statsStatus === 'loading' ? '...' : stats ? String(stats.dossierCount) : statsStatus === 'error' ? '加载失败' : '0'}
            />
            <StatCell
              icon={<Clock size={14} color="var(--accent-purple)" />}
              label="上次诊断"
              value={statsStatus === 'loading' ? '...' : stats ? formatTime(stats.lastDossierAt) : statsStatus === 'error' ? '加载失败' : '暂无'}
            />
            <StatCell
              icon={<Calendar size={14} color="#8ab8a8" />}
              label="注册"
              value={statsStatus === 'loading' ? '...' : stats ? formatTime(stats.createdAt) : statsStatus === 'error' ? '加载失败' : '-'}
            />
          </div>
          {statsStatus === 'error' && (
            <div className="mb-2.5 text-center">
              <button
                onClick={() => { void loadStats(); }}
                className="cursor-pointer border-0 bg-transparent text-[0.72rem] text-[var(--accent-rose)] underline hover:opacity-80"
              >
                {stats ? '统计数据刷新失败，已保留上次数据；点击重试' : '统计数据加载失败，点击重试'}
              </button>
            </div>
          )}
        </>
      )}

      {/* ============ 3. 照片轮播（如有） ============ */}
      {photos.length > 0 && (
        <SectionCard>
          <SectionHeader icon={<ImageIcon size={15} color="var(--accent-rose)" />} title="形象照片" />
          <div className="relative h-[200px] w-full overflow-hidden rounded-xl bg-black/30">
            <img src={photos[photoIndex]} alt={`照片 ${photoIndex + 1}`} className="size-full object-cover" />
            {photos.length > 1 && (
              <>
                <button
                  onClick={() => switchPhoto('prev')}
                  className="absolute left-2 top-1/2 flex size-[38px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-black/50 transition-colors hover:bg-black/70"
                >
                  <ChevronLeft size={20} color="#fff" />
                </button>
                <button
                  onClick={() => switchPhoto('next')}
                  className="absolute right-2 top-1/2 flex size-[38px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-black/50 transition-colors hover:bg-black/70"
                >
                  <ChevronRight size={20} color="#fff" />
                </button>
                <span className="absolute bottom-2 right-3 rounded-lg bg-black/50 px-2 py-0.5 text-[0.7rem] font-semibold text-white">
                  {photoIndex + 1} / {photos.length}
                </span>
              </>
            )}
          </div>
        </SectionCard>
      )}

      {/* ============ 4. 个人信息列表（iOS 设置页风格） ============ */}
      <SectionCard>
        <SectionHeader icon={<User size={15} color="var(--accent-rose)" />} title="基础信息" />
        <InfoRow icon={<User size={14} color="var(--text-muted)" />} label="昵称" value={data.nickname} />
        {data.gender && <InfoRow icon={<User size={14} color="var(--text-muted)" />} label="性别" value={data.gender} />}
        <InfoRow icon={<Briefcase size={14} color="var(--text-muted)" />} label="职业" value={data.occupation} />
        {data.age && <InfoRow icon={<Sparkles size={14} color="var(--text-muted)" />} label="年龄" value={data.age} />}
        {data.maritalStatus && (
          <InfoRow icon={<Heart size={14} color="var(--text-muted)" />} label="状态" value={data.maritalStatus === '已婚' ? '已婚' : (data.hasBoyfriend || '单身')} />
        )}
        {data.surfaceTrait && (
          <InfoRow icon={<Sparkles size={14} color="var(--text-muted)" />} label="人前形象" value={data.surfaceTrait} />
        )}
        {data.innerDesire && (
          <InfoRow icon={<Heart size={14} color="var(--text-muted)" />} label="暗面渴望" value={data.innerDesire} />
        )}
      </SectionCard>

      {/* ============ 历史自白卷宗与人格卡槽 (双管制) ============ */}
      {user && (
        <>
          <div className="mb-2.5 box-border flex items-center justify-between px-1">
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <span className="text-[0.85rem] font-extrabold text-white">
                已封印人格卡
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-xl border border-[#e6b8a2]/38 bg-[#d4968a]/16 px-2 py-0.5 text-[0.72rem] font-bold text-[var(--accent-rose)]">
                {dossiers.length} 张
              </span>
            </div>

            {/* 双管制切换胶囊按键 */}
            <div className="box-border inline-flex shrink-0 items-center whitespace-nowrap rounded-[20px] border border-white/12 bg-white/5 p-0.5">
              <button
                type="button"
                onClick={() => setDossierViewMode('deck')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-2xl border-0 px-2.5 py-1 text-[0.72rem] font-bold transition-all ${
                  dossierViewMode === 'deck'
                    ? 'bg-gradient-to-br from-[var(--accent-pink)] to-[var(--accent-rose)] text-white shadow-[0_0_10px_rgba(223,192,138,0.4)]'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-white'
                }`}
              >
                <Layers size={12} />
                <span>卡牌槽</span>
              </button>
              <button
                type="button"
                onClick={() => setDossierViewMode('list')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-2xl border-0 px-2.5 py-1 text-[0.72rem] font-bold transition-all ${
                  dossierViewMode === 'list'
                    ? 'bg-gradient-to-br from-[var(--accent-pink)] to-[var(--accent-rose)] text-white shadow-[0_0_10px_rgba(223,192,138,0.4)]'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-white'
                }`}
              >
                <FileText size={12} />
                <span>清单</span>
              </button>
            </div>
          </div>

          {dossiersStatus === 'error' && dossiers.length > 0 && (
            <div className="mb-2 flex items-center justify-between rounded-[10px] border border-[#fb923c]/25 bg-[#fb923c]/10 px-3.5 py-2 text-[0.74rem] text-[#fed7aa]">
              <span>最新数据刷新失败，已显示缓存记录</span>
              <button
                onClick={() => { void loadDossiers(); }}
                className="cursor-pointer border-0 bg-transparent text-[0.74rem] font-semibold text-[#fb923c] underline hover:opacity-80"
              >
                重试
              </button>
            </div>
          )}

          {dossiersStatus === 'loading' && dossiers.length === 0 ? (
            <SectionCard>
              <div className="px-2 py-2.5 text-center text-[0.8rem] text-[var(--text-muted)]">
                <Loader2 size={16} className="mr-1.5 inline-block animate-spin align-middle text-[var(--accent-rose)]" />
                <span>加载中...</span>
              </div>
            </SectionCard>
          ) : dossiersStatus === 'error' && dossiers.length === 0 ? (
            <SectionCard>
              <div className="px-2 py-4 text-center">
                <div className="mb-2.5 text-[0.8rem] text-[#ef4444]">
                  {dossiersError || '加载历史自白卷宗失败'}
                </div>
                <button
                  onClick={() => { void loadDossiers(); }}
                  className="btn-secondary rounded-xl px-4 py-1.5 text-[0.74rem]"
                >
                  点击重试
                </button>
              </div>
            </SectionCard>
          ) : dossierViewMode === 'deck' ? (
            <PersonalCardDeck
              dossiers={dossiers}
              onViewDossier={onViewDossier}
              onStartQuiz={onStartQuiz}
            />
          ) : (
            <SectionCard>
              {dossiers.length === 0 ? (
                <div className="px-2 py-3.5 text-center text-[0.8rem] italic text-[var(--text-muted)]">
                  暂无历史自白卷宗记录
                </div>
              ) : (
                dossiers.map((dos) => {
                  const title = dos.chapter1?.nickname
                    ? `${dos.chapter1.nickname}的自白卷宗`
                    : '自白卷宗';
                  const date = formatTime(dos.createdAt);
                  return (
                    <SettingsRow
                      key={dos.id}
                      icon={<FileText size={16} color="var(--accent-rose)" />}
                      iconBg="rgba(208, 168, 142, 0.12)"
                      label={title}
                      subtitle={`生成于 ${date}`}
                      onClick={() => onViewDossier?.(dos)}
                    />
                  );
                })
              )}
            </SectionCard>
          )}
        </>
      )}

      {/* ============ 5. 账号管理（仅登录用户，iOS 设置页风格） ============ */}
      {user && (
        <>
          <SectionLabel>账号与安全</SectionLabel>
          <SectionCard>
            {onChangePassword && (
              <SettingsRow
                icon={<KeyRound size={16} color="var(--accent-purple)" />}
                iconBg="rgba(208,184,146, 0.12)"
                label="修改密码"
                onClick={onChangePassword}
              />
            )}
            {onLogout && (
              <SettingsRow
                icon={<LogOut size={16} color="#fb923c" />}
                iconBg="rgba(251, 146, 60, 0.12)"
                label="退出登录"
                onClick={onLogout}
              />
            )}
          </SectionCard>

          <SectionLabel>危险区域</SectionLabel>
          <SectionCard>
            {onDeleteAccount && (
              <SettingsRow
                icon={<Trash2 size={16} color="#ef4444" />}
                iconBg="rgba(239, 68, 68, 0.12)"
                label="注销账号"
                subtitle="注销后账号将无法再登录"
                onClick={onDeleteAccount}
                danger
              />
            )}
          </SectionCard>
        </>
      )}

      {!user && (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/2 px-5 py-5.5 text-center text-[0.82rem] text-[var(--text-muted)]">
          <Shield size={32} color="rgba(208, 168, 142, 0.35)" className="mx-auto mb-2" />
          <div className="mb-3.5">登录后可同步卷宗至云端并管理账号</div>
          {onLoginClick && (
            <button
              onClick={onLoginClick}
              className="btn-glow inline-flex cursor-pointer items-center gap-1.5 rounded-[14px] px-5.5 py-2 text-[0.82rem]"
            >
              <LogIn size={14} />
              <span>立即登录 / 注册</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// ============ 复用样式组件 ============

const SectionCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="glass-card portal-base-card mb-2.5 rounded-2xl border border-[#e6b8a2]/16 bg-[#141216]/72 px-4 py-3.5">
    {children}
  </div>
);

const SectionHeader: React.FC<{ icon: React.ReactNode; title: string }> = ({ icon, title }) => (
  <div className="mb-2.5 flex items-center gap-2 border-b border-white/7 pb-2">
    {icon}
    <span className="text-[0.82rem] font-bold text-white">{title}</span>
  </div>
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="px-1 pb-1.5 pt-3 text-[0.7rem] font-bold uppercase tracking-[0.06em] text-[var(--accent-rose)] opacity-85">
    {children}
  </div>
);

const InfoRow: React.FC<{ icon: React.ReactNode; label: string; value?: string }> = ({ icon, label, value }) => (
  <div className="flex items-start gap-2.5 py-1.5">
    <div className="flex min-w-[74px] shrink-0 items-center gap-1.5">
      {icon}
      <span className="text-[0.76rem] text-[var(--text-secondary)]">{label}</span>
    </div>
    <span className="flex-1 break-words text-[0.82rem] font-semibold text-white">
      {value || <span className="font-normal italic text-[var(--text-muted)]">未填写</span>}
    </span>
  </div>
);

const StatCell: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div className="glass-card portal-base-card rounded-[14px] border border-[#e6b8a2]/20 bg-gradient-to-br from-[#e6b8a2]/8 to-[#141216]/75 px-2 py-2.5 text-center">
    <div className="mb-1 flex items-center justify-center">
      {icon}
    </div>
    <div className="mb-0.5 text-[0.64rem] text-[var(--text-secondary)]">{label}</div>
    <div className="text-[0.84rem] font-extrabold text-white">{value}</div>
  </div>
);

const SettingsRow: React.FC<{
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  subtitle?: string;
  onClick?: () => void;
  danger?: boolean;
}> = ({ icon, iconBg, label, subtitle, onClick, danger }) => (
  <button
    onClick={onClick}
    className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border-0 border-b border-white/4 bg-transparent px-1 py-2.5 transition-colors hover:bg-white/4 ${
      danger ? 'text-[#ef4444]' : 'text-[var(--text-primary)]'
    }`}
  >
    <div
      className="flex size-8 shrink-0 items-center justify-center rounded-lg"
      style={{ background: iconBg }}
    >
      {icon}
    </div>
    <div className="flex-1 text-left">
      <div className="text-[0.86rem] font-semibold">{label}</div>
      {subtitle && <div className="mt-0.5 text-[0.7rem] text-[var(--text-muted)]">{subtitle}</div>}
    </div>
    <Chevron size={16} color="var(--text-muted)" />
  </button>
);
