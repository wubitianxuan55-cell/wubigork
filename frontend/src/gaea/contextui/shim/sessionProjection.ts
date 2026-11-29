// P0 shim for @deepseek-ai/dsh-session-projection: augmentation targets only.
// Keep these interfaces EMPTY so the vendored shared/types.ts augmentation can
// declare the members without declaration-merging conflicts (the members live in
// vendor/src/shared/types.ts, which must stay byte-identical to upstream).
/* eslint-disable @typescript-eslint/no-empty-object-type -- intentional augmentation targets */
export interface SessionProjectionMap {}
export interface SessionProjectionStateMap {}
