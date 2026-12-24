import React from 'react';
import { UserCheck, Sparkles, ChevronRight } from 'lucide-react';
import type { ChapterOneData } from '../../data/chapterStructure';

interface PortalUserCardProps {
  basicInfo?: ChapterOneData | null;
  onGoToBasicInfo: () => void;
  sealedPersonaCount?: number;
}

export const PortalUserCard: React.FC<PortalUserCardProps> = ({
  basicInfo,
  onGoToBasicInfo,
  sealedPersonaCount = 0,
}) => {
  const nickname = basicInfo?.nickname?.trim();
  const isRegistered = Boolean(nickname);
  const occupation = basicInfo?.occupation?.trim();
  const personaTrait = basicInfo?.personaTrait?.trim();
  const innerDesire = basicInfo?.innerDesire?.trim();
  const hasMissingDetails = isRegistered && (!occupation || !innerDesire);

  const accentColor = isRegistered
    ? (hasMissingDetails ? '#7fc2a3' : '#d0b892')
    : '#e6b8a2';

  return (
    <button
      type="button"
      onClick={onGoToBasicInfo}
      className="glass-card portal-base-card"
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: '100%',
        minHeight: 86,
        padding: '0.95rem 1rem',
        borderRadius: 18,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        cursor: 'pointer',
        border: isRegistered
          ? (hasMissingDetails ? '1px solid rgba(127, 194, 163, 0.36)' : '1px solid rgba(208, 184, 146, 0.38)')
          : '1px solid rgba(230, 184, 162, 0.36)',
        background: '#0e0b10',
        boxShadow: '0 14px 32px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        marginBottom: '0.85rem',
        boxSizing: 'border-box',
        textAlign: 'left',
        fontFamily: 'inherit',
      }}
    >
      {/* 黑曜香槟 Hero 实拍底图 + 左侧阅读暗角遮罩 */}
      <img
        src="/images/hero-obsidian.webp"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: '76% 48%',
          opacity: 0.72,
          pointerEvents: 'none',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(95deg, rgba(12, 10, 14, 0.92) 0%, rgba(12, 10, 14, 0.72) 52%, rgba(12, 10, 14, 0.28) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* 右上角环境微光斑 */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: -28,
          right: -20,
          width: 110,
          height: 110,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${accentColor}26 0%, transparent 70%)`,
          pointerEvents: 'none',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0, position: 'relative', zIndex: 1 }}>
        <span
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: isRegistered
              ? (hasMissingDetails ? 'rgba(127, 194, 163, 0.16)' : 'rgba(208, 184, 146, 0.16)')
              : 'rgba(230, 184, 162, 0.16)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            border: `1px solid ${accentColor}66`,
            boxShadow: `0 0 14px ${accentColor}30, inset 0 1px 0 rgba(255, 255, 255, 0.22)`,
          }}
        >
          {isRegistered ? (
            <UserCheck size={17} color={accentColor} />
          ) : (
            <Sparkles size={17} stroke="url(#rose-magenta-gradient)" />
          )}
        </span>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.9rem',
              fontWeight: 800,
              color: '#fff',
              lineHeight: 1.25,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {isRegistered ? `代号：${nickname} · 假面档案` : '身份与表里假面登记'}
          </div>
          <div
            style={{
              fontSize: '0.71rem',
              color: isRegistered ? 'rgba(255,255,255,0.74)' : 'var(--text-secondary)',
              lineHeight: 1.25,
              marginTop: 3,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {isRegistered
              ? (hasMissingDetails
                  ? `已建档 · 建议补全职业与渴望设定${sealedPersonaCount > 0 ? ` · 已封印人格卡 ${sealedPersonaCount} 张` : ''}`
                  : (occupation
                      ? `真实职业：${occupation}${personaTrait ? ` · 人前：${personaTrait}` : ''}${sealedPersonaCount > 0 ? ` · 已封印人格卡 ${sealedPersonaCount} 张` : ''}`
                      : `真实设定已密存存证${sealedPersonaCount > 0 ? ` · 已封印人格卡 ${sealedPersonaCount} 张` : ''}`))
              : `录入真实职业与人前假面设定${sealedPersonaCount > 0 ? ` · 已封印人格卡 ${sealedPersonaCount} 张` : ''}`}
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.2rem',
          color: accentColor,
          background: `${accentColor}18`,
          border: `1px solid ${accentColor}45`,
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.18)',
          padding: '0.26rem 0.58rem 0.26rem 0.68rem',
          borderRadius: 999,
          flexShrink: 0,
          position: 'relative',
        }}
      >
        <span style={{ fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
          {isRegistered ? (hasMissingDetails ? '补全资料' : '修改资料') : '去登记'}
        </span>
        <ChevronRight size={14} />
      </div>
    </button>
  );
};

