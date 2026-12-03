/**
 * A content pack's files, keyed by pack-relative POSIX path, such as "common/calendar.json". Text files
 * (.json, .yaml, .md) are strings; images (.png) are bytes.
 */
export type PackFiles = Readonly<Record<string, string | Uint8Array>>
