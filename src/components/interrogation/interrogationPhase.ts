export type InterrogationPhaseKey = 'initial' | 'pressure' | 'fracture' | 'final' | 'sealed';

export interface InterrogationPhase {
  key: InterrogationPhaseKey;
  roman: string;
  label: string;
  examinerTag: string;
  statusHint: string;
}

export function resolveInterrogationPhase(
  currentTurns: number,
  maxTurns: number,
  locked: boolean
): InterrogationPhase {
  if (locked) {
    return {
      key: 'sealed',
      roman: 'V',
      label: '已封存',
      examinerTag: '终审 · 封存',
      statusHint: '审讯结束 · 等待裁定归档',
    };
  }
  const safeMax = Math.max(1, maxTurns);
  const ratio = currentTurns / safeMax;

  if (currentTurns <= 0) {
    return {
      key: 'initial',
      roman: 'I',
      label: '初讯',
      examinerTag: '主审 · 初讯',
      statusHint: '单向镜记录 · 底牌已调阅',
    };
  }
  if (ratio < 0.5) {
    return {
      key: 'pressure',
      roman: 'II',
      label: '逼供',
      examinerTag: '主审 · 逼问',
      statusHint: '供词核对中 · 矛盾已标记',
    };
  }
  if (ratio < 0.85) {
    return {
      key: 'fracture',
      roman: 'III',
      label: '破防',
      examinerTag: '主审 · 钉死',
      statusHint: '压迫升级 · 不容回避',
    };
  }
  return {
    key: 'final',
    roman: 'IV',
    label: '终审',
    examinerTag: '主审 · 终审',
    statusHint: '最后一轮 · 正面交代',
  };
}

export type EvasionKind = 'question' | 'evasive' | 'short' | null;

const EVASIVE_PATTERNS = [
  '不知道',
  '记不清',
  '忘了',
  '随便',
  '没啥',
  '还好',
  '还行',
  '都行',
  '可能吧',
  '算了吧',
  '不想说',
];

/**
 * 前端轻量检测用户供词是否存在「反问」或「敷衍回避」。
 * 仅用于暗室压迫感视觉反馈与笔录留痕标记，不影响服务端判定。
 */
export function detectEvasion(text: string): EvasionKind {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (/[?？]/.test(trimmed) || /^(你呢|凭什么|为什么问我|关你什么事)/.test(trimmed)) {
    return 'question';
  }
  const compact = trimmed.replace(/[。，、！!….\s]/g, '');
  if (compact.length <= 2) {
    return 'short';
  }
  if (EVASIVE_PATTERNS.some((word) => compact === word || (compact.length <= 6 && compact.includes(word)))) {
    return 'evasive';
  }
  return null;
}

export function evasionLabel(kind: EvasionKind): string {
  if (kind === 'question') return '反问越界 · 已记入笔录';
  if (kind === 'evasive') return '措辞回避 · 将被追问';
  if (kind === 'short') return '供词过短 · 疑似敷衍';
  return '';
}

export function evasionWarning(kind: EvasionKind): string {
  if (kind === 'question') return '在审讯室里你没有反问的资格，继续发问会被记入笔录。';
  if (kind === 'evasive') return '检测到回避措辞——主审官会直接钉死你躲开的那部分。';
  if (kind === 'short') return '这么短的一句糊弄不过去，再多交代一点。';
  return '';
}
