/** Paging (pure), shared by the list flows. */
export interface Page {
    page: number;
    limit: number;
    total: number;
    pages: number;
}

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

export function skipFor(page: number, limit: number): number {
    return (page - 1) * limit;
}

export function pageOf(page: number, limit: number, total: number): Page {
    return { page, limit, total, pages: Math.ceil(total / limit) };
}

/** Escapes user text for a case-insensitive "contains" match in a Mongo `$regex`. */
export function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
