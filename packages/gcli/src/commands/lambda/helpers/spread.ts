/** `scaleOptions.scaleUpDelaySeconds` to send (flag wins over the spec) -
    only when set, so gcli still works against an API without the field. */
export function scaleUpDelayOption(
  cmd: { scaleUpDelaySeconds?: string | number },
  spec?: { scaleUpDelaySeconds?: number | string | null },
): { scaleUpDelaySeconds?: number } {
  const value = cmd.scaleUpDelaySeconds ?? spec?.scaleUpDelaySeconds;
  if (value == null || value === '') return {};
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > 600) {
    throw new Error(
      `scaleUpDelaySeconds must be a whole number of seconds from 0 to 600 (got '${value}')`,
    );
  }
  return { scaleUpDelaySeconds: n };
}

/** The spread options to send - only when set, so gcli still works
    against an API without the fields (plan 33). */
export function spreadScaleOptions(
  cmd: { spread?: string; spreadStrict?: string | boolean },
  spec?: { spread?: string | null; spreadStrict?: boolean | string | null },
) {
  const spread = cmd.spread ?? spec?.spread;
  const strict = cmd.spreadStrict ?? spec?.spreadStrict;
  if (spread != null && !['none', 'machines'].includes(String(spread))) {
    throw new Error(`--spread must be 'machines' or 'none' (got '${spread}')`);
  }
  return {
    ...(spread != null
      ? { spread: String(spread) as 'none' | 'machines' }
      : {}),
    ...(strict != null ? { spreadStrict: String(strict) === 'true' } : {}),
  };
}
