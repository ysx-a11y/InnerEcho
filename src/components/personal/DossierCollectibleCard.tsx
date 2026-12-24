import React from 'react';
import type { DossierSummaryContract } from '../../../shared/apiContracts';
import { DEFAULT_CARD_IMAGE } from '../card3d/presetImages';
import { Sparkles, Lock, ShieldCheck } from 'lucide-react';

export interface DossierCollectibleCardProps {
  dossier?: DossierSummaryContract | null;
  isPlaceholder?: boolean;
  onClick?: () => void;
}

function formatCleanSerial(rawId?: string | null): string {
  if (!rawId) return '8260492';
  const clean = rawId.replace(/^(dos|ie|echo)[-_]*/i, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return (clean.length > 8 ? clean.slice(-8) : clean) || '8260492';
}

function formatTime(iso?: string | null): string {
  if (!iso) return '待封印';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '待封印';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  } catch {
    return '待封印';
  }
}

export const DossierCollectibleCard: React.FC<DossierCollectibleCardProps> = ({
  dossier,
  isPlaceholder = false,
  onClick,
}) => {
  const ch1 = dossier?.chapter1;
  const rawNickname = ch1?.nickname?.trim();
  const nickname = isPlaceholder ? '虚位以待' : (rawNickname || '匿密者');
  const occupation = isPlaceholder ? '潜意识沉睡中' : (ch1?.occupation?.trim() || '暗面倾诉者');
  const personaTrait = isPlaceholder ? '' : (ch1?.personaTrait?.trim() || '');
  const serial = isPlaceholder ? '0000000' : formatCleanSerial(dossier?.id);
  const date = isPlaceholder ? '未封印' : formatTime(dossier?.createdAt);
  const innerDesire = ch1?.innerDesire?.trim() || '';

  const photo = (!isPlaceholder && (ch1?.avatarUrls?.[0] || ch1?.avatarUrl))
    ? (ch1.avatarUrls?.[0] || ch1.avatarUrl)
    : DEFAULT_CARD_IMAGE;

  const archetypeTitle = isPlaceholder
    ? '待唤醒 · 专属角色卡'
    : (dossier?.archetypeTitle || ch1?.personaTrait || '暗光解构者');

  const stampWord = isPlaceholder
    ? '虚位以待'
    : (dossier?.archetypeTitle?.replace(/者$|型$/g, '') || ch1?.personaTrait || '潜意识封存').slice(0, 6);

  // 四维维度指标（若卷宗有则使用，若无则使用标准默认值）
  const dominance = dossier?.dominanceIndex ?? 65;
  const submission = dossier?.submissionIndex ?? 70;
  const restraint = dossier?.restraintIndex ?? 60;
  const sensory = dossier?.sensoryThreshold ?? 75;

  return (
    <div
      onClick={onClick}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#111217',
        borderRadius: 18,
        overflow: 'hidden',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        userSelect: 'none',
        boxShadow: '0 20px 48px rgba(0, 0, 0, 0.75), inset 0 0 1px 1px rgba(255, 255, 255, 0.1)',
        border: '1px solid rgba(208, 168, 142, 0.28)',
      }}
    >
      {/* 顶部浮动胶囊导航条 */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          right: 12,
          zIndex: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pointerEvents: 'none',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            background: 'rgba(16,15,18,0.78)',
            border: '1px solid rgba(208, 168, 142, 0.35)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            borderRadius: 20,
            padding: '3px 10px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.4)',
          }}
        >
          <Sparkles size={11} color="var(--accent-rose)" style={{ flexShrink: 0 }} />
          <span
            style={{
              fontSize: '0.74rem',
              fontWeight: 700,
              color: '#ffffff',
              maxWidth: 120,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {nickname}
          </span>
        </div>

        <div
          style={{
            background: 'rgba(208, 168, 142, 0.14)',
            border: '1px solid rgba(208, 168, 142, 0.35)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            borderRadius: 20,
            padding: '3px 8px',
            fontSize: '0.7rem',
            fontWeight: 800,
            color: 'var(--accent-rose)',
            letterSpacing: '0.04em',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          NO. {serial}
        </div>
      </div>

      {/* 主立绘与全息微光层 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          bottom: '33%',
          overflow: 'hidden',
          zIndex: 1,
        }}
      >
        <img
          src={photo}
          alt={nickname}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
            pointerEvents: 'none',
            filter: isPlaceholder ? 'grayscale(0.6) brightness(0.65)' : 'none',
          }}
          draggable={false}
        />

        {/* 占位遮罩 */}
        {isPlaceholder && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: 'rgba(11,10,13,0.55)',
            }}
          >
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'rgba(208, 168, 142, 0.15)',
                border: '1px solid rgba(208, 168, 142, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 20px rgba(208, 168, 142, 0.3)',
              }}
            >
              <Lock size={20} color="var(--accent-rose)" />
            </div>
            <span style={{ fontSize: '0.72rem', color: 'rgba(255, 255, 255, 0.8)', fontWeight: 600 }}>
              待封印人格自白
            </span>
          </div>
        )}

        {/* 底部融合渐变（保证文字高对比度与奢华暗黑氛围） */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(17, 18, 23, 0.15) 0%, rgba(17, 18, 23, 0) 30%, rgba(17, 18, 23, 0.75) 75%, #111217 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* 全息虹彩微光折射 */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(135deg, rgba(208, 168, 142, 0.16) 0%, rgba(200, 194, 204, 0.12) 40%, rgba(158,192,182, 0.14) 80%, transparent 100%)',
            mixBlendMode: 'screen',
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* 绝密朱砂封印印章 */}
      <div
        style={{
          position: 'absolute',
          right: 10,
          bottom: '31%',
          zIndex: 10,
          pointerEvents: 'none',
          transform: 'rotate(-10deg)',
          opacity: 0.92,
        }}
      >
        <svg
          width={84}
          height={84}
          viewBox="0 0 100 100"
          style={{ color: isPlaceholder ? '#6b7280' : '#8a1515' }}
        >
          <defs>
            <path
              id={`deck-stamp-arc-${serial}`}
              d="M 12,50 A 38,38 0 1,1 88,50 A 38,38 0 1,1 12,50"
              fill="none"
            />
          </defs>
          <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2, 2" />
          <text fill="currentColor" fontSize="6.8" fontWeight="800" letterSpacing="0.6">
            <textPath href={`#deck-stamp-arc-${serial}`} startOffset="50%" textAnchor="middle">
              {isPlaceholder ? '镜界自白 · 虚位以待 • ARCHIVE' : '镜界自白 · 绝密卷宗 • ARCHIVE'}
            </textPath>
          </text>
          <text
            x="50"
            y="54"
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="900"
            fill="currentColor"
            style={{ fontStyle: 'italic', letterSpacing: '0.05em' }}
          >
            {stampWord}
          </text>
        </svg>
      </div>

      {/* 底部卷宗剖析属性卡身（Bottom Panel） */}
      <div
        style={{
          marginTop: 'auto',
          background: 'linear-gradient(180deg, rgba(17, 18, 23, 0.92) 0%, #111217 100%)',
          padding: '10px 12px 10px',
          boxSizing: 'border-box',
          zIndex: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        {/* 原型主标题与职业人设 */}
        <div>
          <div
            style={{
              fontSize: '0.94rem',
              fontWeight: 800,
              color: '#ffffff',
              letterSpacing: '0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.25,
            }}
          >
            {archetypeTitle}
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              color: 'rgba(255, 255, 255, 0.65)',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              marginTop: 2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            <span style={{ color: 'rgba(255, 255, 255, 0.85)' }}>{occupation}</span>
            {personaTrait && (
              <>
                <span style={{ opacity: 0.35 }}>|</span>
                <span style={{ color: 'var(--accent-rose)', fontWeight: 600 }}>{personaTrait}</span>
              </>
            )}
          </div>
        </div>

        {/* 四维属性药丸矩阵 / 占位引导 */}
        {isPlaceholder ? (
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px dashed rgba(208, 168, 142, 0.35)',
              borderRadius: 8,
              padding: '6px 8px',
              fontSize: '0.68rem',
              color: 'rgba(255, 255, 255, 0.72)',
              textAlign: 'center',
              lineHeight: 1.4,
            }}
          >
            完成 50 题全景测验，封印专属实体角色卡
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: 4,
            }}
          >
            <div
              style={{
                background: 'rgba(208, 168, 142, 0.08)',
                border: '1px solid rgba(208, 168, 142, 0.22)',
                borderRadius: 6,
                padding: '2px 6px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.64rem', color: 'rgba(255, 255, 255, 0.7)' }}>DOM 支配</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent-rose)' }}>{dominance}%</span>
            </div>

            <div
              style={{
                background: 'rgba(208, 168, 142, 0.08)',
                border: '1px solid rgba(208, 168, 142, 0.22)',
                borderRadius: 6,
                padding: '2px 6px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.64rem', color: 'rgba(255, 255, 255, 0.7)' }}>SUB 臣服</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent-rose)' }}>{submission}%</span>
            </div>

            <div
              style={{
                background: 'rgba(208, 168, 142, 0.08)',
                border: '1px solid rgba(208, 168, 142, 0.22)',
                borderRadius: 6,
                padding: '2px 6px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.64rem', color: 'rgba(255, 255, 255, 0.7)' }}>RES 克制</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent-rose)' }}>{restraint}%</span>
            </div>

            <div
              style={{
                background: 'rgba(208, 168, 142, 0.08)',
                border: '1px solid rgba(208, 168, 142, 0.22)',
                borderRadius: 6,
                padding: '2px 6px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '0.64rem', color: 'rgba(255, 255, 255, 0.7)' }}>SEN 感官</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent-rose)' }}>{sensory}%</span>
            </div>
          </div>
        )}

        {/* 底部防伪编码与安全标注 */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingTop: 4,
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            fontSize: '0.62rem',
            color: 'rgba(255, 255, 255, 0.45)',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <ShieldCheck size={11} color="var(--accent-rose)" style={{ opacity: 0.7 }} />
            <span>镜界自白 · 绝密档案</span>
          </span>
          <span>{date}</span>
        </div>
      </div>
    </div>
  );
};

