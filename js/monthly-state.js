// --- Monthly Budget State Management ---

export const MONTHLY_STORAGE_KEY = 'pocketpop_monthly';

export const monthlyState = {
    income: 0,
    categories: [] // Array of { id, name, percentage, costs: [{ id, name, amount }] }
};

let idSeq = 0;

function generateId(prefix) {
    idSeq += 1;
    return `${prefix}_${Date.now()}_${idSeq}`;
}

function round2(value) {
    const num = Math.round((Number(value) + Number.EPSILON) * 100) / 100;
    return Object.is(num, -0) ? 0 : num;
}

function roundPct(value) {
    const num = Math.round((Number(value) + Number.EPSILON) * 100) / 100;
    return Object.is(num, -0) ? 0 : num;
}

export function formatCurrency(amount) {
    const val = round2(Number(amount) || 0);
    if (val < 0) {
        return `-$${Math.abs(val).toFixed(2)}`;
    }
    return `$${val.toFixed(2)}`;
}

export function formatPercent(pct) {
    const val = roundPct(Number(pct) || 0);
    return `${parseFloat(val.toFixed(2))}%`;
}

export function loadMonthlyData() {
    const raw = localStorage.getItem(MONTHLY_STORAGE_KEY);
    if (!raw) {
        monthlyState.income = 0;
        monthlyState.categories = [];
        return false;
    }

    try {
        const parsed = JSON.parse(raw);
        const income = Number(parsed.income);
        monthlyState.income = !isNaN(income) && income >= 0 ? round2(income) : 0;

        if (Array.isArray(parsed.categories)) {
            monthlyState.categories = parsed.categories
                .filter(cat => cat && typeof cat === 'object')
                .map(cat => {
                    const pct = Number(cat.percentage);
                    const costs = Array.isArray(cat.costs)
                        ? cat.costs
                            .filter(cost => cost && typeof cost === 'object')
                            .map(cost => {
                                const amt = Number(cost.amount);
                                return {
                                    id: typeof cost.id === 'string' && cost.id ? cost.id : generateId('cost'),
                                    name: typeof cost.name === 'string' ? cost.name : '',
                                    amount: !isNaN(amt) && amt > 0 ? round2(amt) : 0
                                };
                            })
                            .filter(cost => cost.name.trim() !== '' && cost.amount > 0)
                        : [];

                    return {
                        id: typeof cat.id === 'string' && cat.id ? cat.id : generateId('mcat'),
                        name: typeof cat.name === 'string' ? cat.name : 'Category',
                        percentage: !isNaN(pct) && pct >= 0 ? roundPct(pct) : 0,
                        costs
                    };
                });
        } else {
            monthlyState.categories = [];
        }
        return true;
    } catch (err) {
        console.error('Failed to parse monthly storage data:', err);
        monthlyState.income = 0;
        monthlyState.categories = [];
        return false;
    }
}

export function saveMonthlyData() {
    const payload = {
        income: round2(monthlyState.income),
        categories: monthlyState.categories.map(cat => ({
            id: cat.id,
            name: cat.name,
            percentage: roundPct(cat.percentage),
            costs: (cat.costs || []).map(cost => ({
                id: cost.id,
                name: cost.name,
                amount: round2(cost.amount)
            }))
        }))
    };
    localStorage.setItem(MONTHLY_STORAGE_KEY, JSON.stringify(payload));
}

export function resetMonthlyData() {
    monthlyState.income = 0;
    monthlyState.categories = [];
    saveMonthlyData();
}

export function setMonthlyIncome(amount) {
    const num = Number(amount);
    monthlyState.income = !isNaN(num) && num >= 0 ? round2(num) : 0;
    saveMonthlyData();
    return monthlyState.income;
}

export function addMonthlyCategory(name, percentage) {
    const cat = {
        id: generateId('mcat'),
        name: String(name).trim(),
        percentage: roundPct(percentage),
        costs: []
    };
    monthlyState.categories.push(cat);
    saveMonthlyData();
    return cat;
}

export function updateMonthlyCategory(catId, name, percentage) {
    const cat = monthlyState.categories.find(c => c.id === catId);
    if (!cat) return null;
    cat.name = String(name).trim();
    cat.percentage = roundPct(percentage);
    saveMonthlyData();
    return cat;
}

export function deleteMonthlyCategory(catId) {
    const idx = monthlyState.categories.findIndex(c => c.id === catId);
    if (idx === -1) return false;
    monthlyState.categories.splice(idx, 1);
    saveMonthlyData();
    return true;
}

export function reorderMonthlyCategories(orderedIds) {
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) return false;
    const catMap = new Map(monthlyState.categories.map(c => [c.id, c]));
    const reordered = [];

    orderedIds.forEach(id => {
        const cat = catMap.get(id);
        if (cat) {
            reordered.push(cat);
            catMap.delete(id);
        }
    });

    // Preserve any remaining categories just in case
    catMap.forEach(cat => reordered.push(cat));

    monthlyState.categories = reordered;
    saveMonthlyData();
    return true;
}

export function addRecurringCost(catId, name, amount) {
    const cat = monthlyState.categories.find(c => c.id === catId);
    if (!cat) return null;
    const cost = {
        id: generateId('cost'),
        name: String(name).trim(),
        amount: round2(amount)
    };
    cat.costs.push(cost);
    saveMonthlyData();
    return cost;
}

export function updateRecurringCost(catId, costId, name, amount) {
    const cat = monthlyState.categories.find(c => c.id === catId);
    if (!cat) return null;
    const cost = cat.costs.find(item => item.id === costId);
    if (!cost) return null;
    cost.name = String(name).trim();
    cost.amount = round2(amount);
    saveMonthlyData();
    return cost;
}

export function deleteRecurringCost(catId, costId) {
    const cat = monthlyState.categories.find(c => c.id === catId);
    if (!cat) return false;
    const idx = cat.costs.findIndex(item => item.id === costId);
    if (idx === -1) return false;
    cat.costs.splice(idx, 1);
    saveMonthlyData();
    return true;
}

export function getMonthlySummary() {
    const income = round2(monthlyState.income);
    const categories = monthlyState.categories.map(cat => {
        const percentage = roundPct(cat.percentage);
        const allocated = round2((income * percentage) / 100);
        const costs = Array.isArray(cat.costs) ? cat.costs : [];
        const recurringTotal = round2(costs.reduce((sum, c) => sum + (Number(c.amount) || 0), 0));
        const leftToSpend = round2(allocated - recurringTotal);
        const isOverBudget = leftToSpend < 0;
        const usagePercent = allocated > 0
            ? Math.min(100, round2((recurringTotal / allocated) * 100))
            : (recurringTotal > 0 ? 100 : 0);

        return {
            id: cat.id,
            name: cat.name,
            percentage,
            allocated,
            recurringTotal,
            leftToSpend,
            isOverBudget,
            usagePercent,
            costs
        };
    });

    const totalAllocatedPct = roundPct(categories.reduce((sum, c) => sum + c.percentage, 0));
    const totalAllocated = round2(categories.reduce((sum, c) => sum + c.allocated, 0));
    const totalRecurring = round2(categories.reduce((sum, c) => sum + c.recurringTotal, 0));
    const totalLeftToSpend = round2(categories.reduce((sum, c) => sum + c.leftToSpend, 0));

    let allocationStatus = 'under';
    if (categories.length > 0 && Math.abs(totalAllocatedPct - 100) < 0.001) {
        allocationStatus = 'exact';
    } else if (totalAllocatedPct > 100) {
        allocationStatus = 'over';
    }

    const unallocatedPct = allocationStatus === 'under' ? roundPct(100 - totalAllocatedPct) : 0;
    const unallocatedAmount = allocationStatus === 'under' ? round2(income - totalAllocated) : 0;
    const overAllocatedPct = allocationStatus === 'over' ? roundPct(totalAllocatedPct - 100) : 0;
    const overAllocatedAmount = allocationStatus === 'over' ? round2(totalAllocated - income) : 0;

    return {
        income,
        categories,
        totalAllocatedPct,
        totalAllocated,
        totalRecurring,
        totalLeftToSpend,
        allocationStatus,
        unallocatedPct,
        unallocatedAmount,
        overAllocatedPct,
        overAllocatedAmount
    };
}
