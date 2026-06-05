export function parseCosts(costStr) {
    if (!costStr) return {};
    const result = {};
    costStr.split("|").forEach(entry => {
        const parts = entry.trim().split(":");
        const resource = parts[0].trim();
        const amount = parseFloat(parts[1]);
        if (resource && !isNaN(amount)) result[resource] = amount;
    });
    return result;
}
