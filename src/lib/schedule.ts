/** Utilidades de horário de Brasília (America/Sao_Paulo). */

const TZ = "America/Sao_Paulo";

const timeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "14:35:07" no fuso de Brasília. */
export function brasiliaTime(date = new Date()) {
  return timeFormatter.format(date);
}

/** "sexta-feira, 04/09/2026" no fuso de Brasília. */
export function brasiliaDate(date = new Date()) {
  return dateFormatter.format(date);
}

/** Minutos desde a meia-noite no fuso de Brasília. */
export function brasiliaMinutes(date = new Date()) {
  const [h = "0", m = "0"] = brasiliaTime(date).split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * Um conteúdo é exibido quando não tem agendamento ou quando o horário de
 * Brasília já alcançou o horário agendado (formato "HH:MM").
 */
export function isScheduleActive(startAt?: string, date = new Date()) {
  if (!startAt) return true;
  const [h, m] = startAt.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return true;
  return brasiliaMinutes(date) >= (h as number) * 60 + (m as number);
}
