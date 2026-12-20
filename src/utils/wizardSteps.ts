export const WIZARD_STEPS = ['هویت و پدر', 'والدین و همسر', 'فرزندان', 'مشخصات', 'عکس و ثبت نهایی'] as const;
export const WIZARD_STEP_COUNT = WIZARD_STEPS.length;

export function clampStep(step: number): number {
  return Math.max(0, Math.min(WIZARD_STEP_COUNT - 1, Math.floor(step)));
}

/** Returns an error message if the wizard cannot leave `step` forward, else null. */
export function validateStep(step: number, firstName: string): string | null {
  if (step === 0 && !firstName.trim()) return 'لطفاً نام عضو را وارد کنید.';
  return null;
}

/** Target step when jumping (pill click) — forward jumps require a name. */
export function nextStep(current: number, target: number, firstName: string): { step: number; error: string | null } {
  const t = clampStep(target);
  if (t > current) {
    const err = validateStep(0, firstName);
    if (err) return { step: 0, error: err };
  }
  return { step: t, error: null };
}
