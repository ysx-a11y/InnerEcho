import React from 'react';
import type { AdminDossier } from '../../adminTypes';
import { Badge } from '../ui/badge';

interface DossierPersonaTabProps {
  dossier: AdminDossier;
  onZoomImage?: (url: string) => void;
}

export const DossierPersonaTab: React.FC<DossierPersonaTabProps> = ({ dossier, onZoomImage }) => {
  const basicFields = [
    { label: '称呼 / 昵称', value: dossier.nickname || '匿名访客' },
    { label: '真实社会职业', value: dossier.q_occupation || dossier.occupation || '未填写' },
    { label: '人前社交特质', value: dossier.personaTrait || '未填写', accent: true },
    { label: '性别', value: dossier.gender || '未填写 / 保密' },
    { label: '年龄', value: dossier.age ? `${dossier.age} 岁` : '未填写' },
    {
      label: '婚姻与伴侣',
      value: `${dossier.maritalStatus || '未填写'}${dossier.hasBoyfriend ? `（${dossier.hasBoyfriend}）` : ''}`,
    },
    { label: '注册邮箱', value: dossier.email || '未登录（匿名访客）', wide: true },
  ];

  const confessionItems = [
    { label: '人前社交面具自述', tag: 'C1', content: dossier.q_surfaceTrait, highlight: false },
    { label: '隐秘深层渴望自白', tag: 'C1', content: dossier.q_innerDesire, highlight: true },
    { label: '暗面触向与边界试探', tag: 'C2', content: dossier.q_boundaryText, highlight: false },
    { label: '偏好的权责与信任关系', tag: 'C2', content: dossier.q_relationPreference, highlight: false },
    { label: '觉醒幻想时刻', tag: 'C2', content: dossier.q_awakeningMoment, highlight: false },
    { label: '潜意识宣泄词句', tag: 'C3', content: dossier.q_secretWords, highlight: false },
    { label: '心流规则与暗示约束', tag: 'C3', content: dossier.q_secretRule, highlight: false },
  ];

  return (
    <div className="w-full space-y-6">
      {/* 1. 极简 dl 基础资料表 */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold text-foreground pb-2 border-b border-border/60">
          登记基础信息
        </h3>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 text-xs">
          {basicFields.map((field) => (
            <div key={field.label} className={field.wide ? 'col-span-2 sm:col-span-3' : 'min-w-0'}>
              <dt className="text-[11px] text-muted-foreground mb-0.5">{field.label}</dt>
              <dd
                className={`font-medium break-words ${
                  field.accent ? 'text-primary' : 'text-foreground'
                }`}
              >
                {field.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 2. 照片 */}
      {dossier.avatarUrls && dossier.avatarUrls.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-foreground pb-2 border-b border-border/60">
            登记照片 ({dossier.avatarUrls.length})
          </h3>
          <div className="flex flex-wrap gap-2.5">
            {dossier.avatarUrls.map((url: string, idx: number) => (
              <button
                key={idx}
                type="button"
                onClick={() => onZoomImage?.(url)}
                className="size-24 rounded-md overflow-hidden border border-border/70 hover:ring-2 hover:ring-primary transition-all cursor-zoom-in shrink-0"
                title="点击放大查看"
              >
                <img src={url} alt={`上传照片 ${idx + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. C1-C3 隐秘自白流 */}
      <section className="space-y-1">
        <h3 className="text-xs font-semibold text-foreground pb-2 border-b border-border/60">
          隐秘自白全文 (C1–C3)
        </h3>
        <div className="divide-y divide-border/50">
          {confessionItems.map((item) => (
            <div
              key={item.label}
              className={`py-3.5 ${item.highlight ? 'pl-3.5 border-l-2 border-l-rose-500/80' : ''}`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-[10px] text-muted-foreground">{item.tag}</span>
                <span className="text-xs font-medium text-foreground">{item.label}</span>
                {item.highlight && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-rose-500/40 text-rose-600 dark:text-rose-400 font-normal">
                    核心
                  </Badge>
                )}
              </div>
              <p className="text-[13px] leading-7 whitespace-pre-wrap break-words text-foreground/90">
                {item.content || <span className="text-muted-foreground italic text-xs">未填写 / 留白</span>}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
export default DossierPersonaTab;
