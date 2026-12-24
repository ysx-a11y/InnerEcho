import React from 'react';
import type { AdminDossier } from '../adminTypes';
import { DossierAuditView } from './dossier/DossierAuditView';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog';

interface DossierDetailModalProps {
  dossier: AdminDossier | null;
  onClose: () => void;
  onUpdateParams?: (id: string, patch: { adminNotes?: string }) => Promise<void> | void;
  onReanalyze?: (id: string) => void;
  onDelete?: (id: string) => void;
  reanalyzingId?: string | null;
  onZoomImage?: (url: string) => void;
  onOpenLlmLogs?: () => void;
}

/**
 * 供「概览大盘」「用户画像」等入口打开单份卷宗时使用的弹窗外壳。
 * 内容完全复用 DossierAuditView，与「卷宗审阅」分栏工作台保持 100% 一致的极简体验。
 */
export const DossierDetailModal: React.FC<DossierDetailModalProps> = ({
  dossier,
  onClose,
  onUpdateParams,
  onReanalyze,
  onDelete,
  reanalyzingId,
  onZoomImage,
  onOpenLlmLogs,
}) => {
  if (!dossier) return null;

  return (
    <Dialog open={Boolean(dossier)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideCloseButton
        className="w-[calc(100%-1.5rem)] max-w-7xl h-[92svh] overflow-hidden flex flex-col p-0 gap-0 bg-background border-border text-foreground shadow-2xl"
      >
        <DialogTitle className="sr-only">
          {dossier.nickname || '匿名访客'} 卷宗审计报告
        </DialogTitle>
        <DialogDescription className="sr-only">
          查看卷宗分析报告、答卷明细、作答者自白与内部管理备注。
        </DialogDescription>
        <DossierAuditView
          dossier={dossier}
          variant="modal"
          onClose={onClose}
          onUpdateParams={onUpdateParams}
          onReanalyze={onReanalyze}
          onDelete={onDelete}
          reanalyzingId={reanalyzingId}
          onZoomImage={onZoomImage}
          onOpenLlmLogs={onOpenLlmLogs}
        />
      </DialogContent>
    </Dialog>
  );
};
export default DossierDetailModal;
