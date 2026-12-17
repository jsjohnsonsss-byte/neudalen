import { GAME_TAGLINE, GAME_TITLE } from '../version';

export const T = {
  title: GAME_TITLE,
  tagline: GAME_TAGLINE,
  hubLead: 'Канал открыт. Выбери срез.',
  pauseTitle: 'Процесс остановлен',
  pauseResume: 'Вернуться',
  pauseLeave: 'Покинуть срез',
  draftTitle: 'Выбор записи',
  draftReroll: 'Сменить предложение',
  winTitle: 'Запись внесена в опись',
  loseTitle: 'Сессия прервана',
  winBody: 'Вынесено из среза.',
  loseBody: 'Невынесенное утрачено.',
  again: 'Ещё срез',
  toHub: 'В хаб',
  errNet: 'Канал не отвечает. Запрос сохранён.',
  errStorage: 'Канал хранения переполнен.',
  ledger: 'Опись',
} as const;
