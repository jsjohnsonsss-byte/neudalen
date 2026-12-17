import { t } from './locale';

const KEYS = [
  'title', 'tagline', 'back', 'toHub', 'again', 'ledger',
  'pauseTitle', 'pauseResume', 'pauseLeave', 'draftTitle', 'draftReroll',
  'winTitle', 'loseTitle', 'winBody', 'loseBody', 'hubLead',
  'treeOpen', 'treeTitle', 'treeLead', 'treePast', 'treeNow', 'treeAhead',
  'treeBuy', 'treeOwned', 'treeLocked', 'treeReturn', 'treeNoImpulse',
  'treeBack', 'treeRank', 'treeNodes', 'treeBranch', 'treeBlocked', 'treeCapstone',
  'contourOpen', 'contourTitle', 'contourLead', 'contourChapter', 'contourNode',
  'contourStart', 'contourDone', 'contourSilent', 'contourRead', 'contourChoices',
  'contourEnding', 'contourPickEnding', 'contourEnded', 'contourReset',
  'contourTarget', 'contourReward',
  'modesTitle', 'modesLead', 'modesLocked', 'modesLive', 'modesPass',
  'modesPassHandoff', 'modesPassSecond', 'modesPassFirst', 'modesPassResult',
  'bossTitle', 'bossAlive',
  'econOpen', 'econTitle', 'wheelTab', 'shopTab', 'marketTab', 'ticketTab', 'vipTab',
  'wheelSpinFree', 'wheelSpinAd', 'wheelChances', 'wheelLimit', 'wheelPity', 'wheelEv',
  'shopEmpty', 'shopLimit', 'shopBuy', 'shopLocked', 'vipActive', 'vipBuy',
  'ticketBuy', 'ticketAds', 'ticketRuns', 'ticketNumber', 'ticketDraw', 'ticketPool',
  'ticketOdds', 'ticketNone',
  'achOpen', 'achTitle', 'achTab', 'achStatusTab', 'achClaim', 'achClaimed',
  'achHidden', 'achProgress', 'achAll', 'statusShow', 'statusShown', 'statusLocked',
  'socOpen', 'socExchange', 'socMail', 'socClan', 'socLive',
  'aucTab', 'aucTitle', 'aucBid', 'aucBuy', 'aucCancel', 'aucSell', 'aucTax', 'aucEnds', 'aucNone',
  'seasonTab', 'seasonTitle', 'seasonLeft', 'seasonConvert', 'seasonClaim', 'seasonArchived',
  'themeTab', 'localeTab', 'analyticsTab', 'errNet', 'errStorage',
] as const;

export type TKey = (typeof KEYS)[number];

export const T = Object.fromEntries(KEYS.map((k) => [k, t(k)])) as Record<TKey, string>;
