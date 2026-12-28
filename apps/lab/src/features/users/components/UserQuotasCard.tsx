import { useState } from 'react';
import { PermissionGate } from '#/components/guards';
import { Button, Card, Input } from '#/components/ui';
import { parseBigIntSafe } from '#/lib/format';

function bytesToMbInput(bytes: bigint | null): string {
  if (bytes === null) return '';
  if (bytes > BigInt(Number.MAX_SAFE_INTEGER)) return '';
  const num = Number(bytes);
  if (!Number.isFinite(num) || !Number.isSafeInteger(num) || num < 0) return '';
  return String(Math.round((num / (1024 * 1024)) * 100) / 100);
}

export function UserQuotasCard({
  currentStorageQuotaBytes,
  currentWorkspaceLimit,
  onSave,
}: {
  currentStorageQuotaBytes?: string | null;
  currentWorkspaceLimit?: number | null;
  onSave: (payload: { storageQuotaBytes?: number | null; workspaceLimit?: number | null }) => void;
}) {
  const currentQuotaBigInt = parseBigIntSafe(currentStorageQuotaBytes);
  const currentQuotaExceedsSafeInt =
    currentQuotaBigInt !== null && currentQuotaBigInt > BigInt(Number.MAX_SAFE_INTEGER);
  const initialQuotaMb = bytesToMbInput(currentQuotaBigInt);
  const initialRoundedMatchesExact =
    currentQuotaBigInt === null ||
    (!currentQuotaExceedsSafeInt &&
      initialQuotaMb !== '' &&
      BigInt(Math.round(Number(initialQuotaMb) * 1024 * 1024)) === currentQuotaBigInt);
  const initialWsLimit =
    currentWorkspaceLimit === null || currentWorkspaceLimit === undefined
      ? ''
      : String(currentWorkspaceLimit);

  const [quotaMb, setQuotaMb] = useState(initialQuotaMb);
  const [resetQuota, setResetQuota] = useState(false);
  const [wsLimit, setWsLimit] = useState(initialWsLimit);
  const [resetWsLimit, setResetWsLimit] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const parseQuotaTargetBytes = ():
    | { ok: true; value: number | null | undefined }
    | { ok: false; error: string } => {
    if (resetQuota) {
      return currentQuotaBigInt === null ? { ok: true, value: undefined } : { ok: true, value: null };
    }
    if (quotaMb === initialQuotaMb) {
      return { ok: true, value: undefined };
    }
    if (quotaMb.trim() === '') {
      return { ok: false, error: 'Enter a valid storage quota or click "Reset".' };
    }
    const parsedMb = Number(quotaMb);
    if (!Number.isFinite(parsedMb) || parsedMb < 0) {
      return { ok: false, error: 'Storage quota must be a non-negative number.' };
    }
    // Avoid silently rounding away 1–few bytes when operator merely typed e.g. "1.0" over "1"
    if (
      !initialRoundedMatchesExact &&
      initialQuotaMb !== '' &&
      parsedMb === Number(initialQuotaMb)
    ) {
      return { ok: true, value: undefined };
    }
    const bytes = Math.round(parsedMb * 1024 * 1024);
    if (!Number.isSafeInteger(bytes) || bytes < 0) {
      return { ok: false, error: 'Storage quota value is out of range.' };
    }
    if (currentQuotaBigInt !== null && BigInt(bytes) === currentQuotaBigInt) {
      return { ok: true, value: undefined };
    }
    return { ok: true, value: bytes };
  };

  const parseWsTargetLimit = ():
    | { ok: true; value: number | null | undefined }
    | { ok: false; error: string } => {
    if (resetWsLimit) {
      return currentWorkspaceLimit === null || currentWorkspaceLimit === undefined
        ? { ok: true, value: undefined }
        : { ok: true, value: null };
    }
    if (wsLimit === initialWsLimit) {
      return { ok: true, value: undefined };
    }
    if (wsLimit.trim() === '') {
      return { ok: false, error: 'Enter a valid workspace limit or click "Reset".' };
    }
    const parsedLimit = Number(wsLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 0 || parsedLimit > 2_147_483_647) {
      return { ok: false, error: 'Workspace limit must be a non-negative whole number.' };
    }
    if (parsedLimit === currentWorkspaceLimit) {
      return { ok: true, value: undefined };
    }
    return { ok: true, value: parsedLimit };
  };

  const quotaPreview = parseQuotaTargetBytes();
  const wsPreview = parseWsTargetLimit();
  const hasChange =
    (quotaPreview.ok && quotaPreview.value !== undefined) ||
    (wsPreview.ok && wsPreview.value !== undefined) ||
    (!quotaPreview.ok && quotaMb !== initialQuotaMb) ||
    (!wsPreview.ok && wsLimit !== initialWsLimit);

  function handleSave() {
    setValidationError(null);
    if (!quotaPreview.ok) {
      setValidationError(quotaPreview.error);
      return;
    }
    if (!wsPreview.ok) {
      setValidationError(wsPreview.error);
      return;
    }

    const payload: { storageQuotaBytes?: number | null; workspaceLimit?: number | null } = {};
    if (quotaPreview.value !== undefined) payload.storageQuotaBytes = quotaPreview.value;
    if (wsPreview.value !== undefined) payload.workspaceLimit = wsPreview.value;

    if (Object.keys(payload).length === 0) {
      return;
    }

    onSave(payload);
  }

  return (
    <PermissionGate permission="admin:users:quota">
      <Card className="space-y-3">
        <h2 className="text-[15px] font-semibold text-[var(--ms-text-primary)]">Quota Overrides</h2>
        <p className="text-[12px] text-[var(--ms-text-muted)]">
          Edit a value to override, or use Reset to revert to platform defaults.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-[11px] font-medium text-[var(--ms-text-muted)]">
                Storage Quota (MB)
              </label>
              {currentQuotaBigInt !== null &&
                (resetQuota ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResetQuota(false);
                      setQuotaMb(initialQuotaMb);
                      setValidationError(null);
                    }}
                    className="text-[11px] text-[var(--ms-text-secondary)] hover:underline"
                  >
                    Cancel reset
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setResetQuota(true);
                      setQuotaMb('');
                      setValidationError(null);
                    }}
                    className="text-[11px] text-[var(--ms-primary)] hover:underline"
                  >
                    Reset
                  </button>
                ))}
            </div>
            <Input
              type="number"
              min={0}
              step="any"
              value={resetQuota ? '' : quotaMb}
              onChange={(e) => {
                setResetQuota(false);
                setQuotaMb(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={resetQuota ? 'Will reset to default' : 'Default'}
              className="tabular-nums"
            />
            {currentQuotaBigInt !== null && (
              <p className="mt-1 text-[10px] text-[var(--ms-text-muted)] tabular-nums">
                Current exact: {currentQuotaBigInt.toString()} bytes
                {currentQuotaExceedsSafeInt
                  ? ' (exceeds safe MB input precision)'
                  : !initialRoundedMatchesExact
                    ? ' (rounded in MB input)'
                    : ''}
              </p>
            )}
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-[11px] font-medium text-[var(--ms-text-muted)]">
                Workspace Limit
              </label>
              {currentWorkspaceLimit !== null &&
                currentWorkspaceLimit !== undefined &&
                (resetWsLimit ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResetWsLimit(false);
                      setWsLimit(initialWsLimit);
                      setValidationError(null);
                    }}
                    className="text-[11px] text-[var(--ms-text-secondary)] hover:underline"
                  >
                    Cancel reset
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setResetWsLimit(true);
                      setWsLimit('');
                      setValidationError(null);
                    }}
                    className="text-[11px] text-[var(--ms-primary)] hover:underline"
                  >
                    Reset
                  </button>
                ))}
            </div>
            <Input
              type="number"
              min={0}
              step={1}
              value={resetWsLimit ? '' : wsLimit}
              onChange={(e) => {
                setResetWsLimit(false);
                setWsLimit(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={resetWsLimit ? 'Will reset to default' : 'Default'}
              className="tabular-nums"
            />
          </div>
        </div>
        {validationError && (
          <p className="text-[12px] text-[var(--ms-danger-text)]">{validationError}</p>
        )}
        <Button variant="secondary" disabled={!hasChange} onClick={handleSave}>
          Update quotas
        </Button>
      </Card>
    </PermissionGate>
  );
}
