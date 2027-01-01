export function getPagination(query) {
    const page = Math.max(
        Number.parseInt(query.page, 10) || 1,
        1
    );

    const perPage = Math.min(
        Math.max(Number.parseInt(query.per_page, 10) || 20, 1),
        100
    );

    const offset = (page - 1) * perPage;

    return {
        page,
        perPage,
        offset
    };
}
