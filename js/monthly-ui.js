// --- Monthly Budget UI & Interaction Controller ---
import {
    monthlyState,
    loadMonthlyData,
    resetMonthlyData,
    setMonthlyIncome,
    addMonthlyCategory,
    updateMonthlyCategory,
    deleteMonthlyCategory,
    reorderMonthlyCategories,
    addRecurringCost,
    updateRecurringCost,
    deleteRecurringCost,
    getMonthlySummary,
    formatCurrency,
    formatPercent
} from './monthly-state.js';
import { els, updateUI } from './ui.js';
import { closeMenu } from './menu.js';
import { updateDrawerUI } from './drawer.js';
import { openCustomConfirm } from './modals.js';
import { showError } from './formatters.js';

const monthlyEls = {
    btnModeDaily: document.getElementById('btn-mode-daily'),
    btnModeMonthly: document.getElementById('btn-mode-monthly'),
    dailyViewContent: document.getElementById('daily-view-content'),
    viewMonthly: document.getElementById('view-monthly'),

    incomeInput: document.getElementById('monthly-income-input'),
    allocationBanner: document.getElementById('monthly-allocation-banner'),

    overviewHero: document.getElementById('monthly-overview-hero'),
    totalLeft: document.getElementById('monthly-total-left'),
    totalAllocated: document.getElementById('monthly-total-allocated'),
    totalAllocatedPct: document.getElementById('monthly-total-allocated-pct'),
    totalRecurring: document.getElementById('monthly-total-recurring'),
    unallocatedLabel: document.getElementById('monthly-overview-unallocated-label'),
    unallocatedValue: document.getElementById('monthly-overview-unallocated-value'),
    overviewCategories: document.getElementById('monthly-overview-categories'),

    reorderHint: document.getElementById('monthly-reorder-hint'),
    btnAddCategory: document.getElementById('btn-monthly-add-cat'),
    btnAddCategoryEmpty: document.getElementById('btn-monthly-add-cat-empty'),
    emptyState: document.getElementById('monthly-empty-state'),
    categoriesList: document.getElementById('monthly-categories-list'),
    btnReset: document.getElementById('btn-monthly-reset'),

    modalCategory: document.getElementById('modal-monthly-category'),
    modalCategoryContent: document.getElementById('monthly-category-modal-content'),
    btnCloseCategoryModal: document.getElementById('btn-close-monthly-cat'),
    categoryModalTitle: document.getElementById('monthly-cat-modal-title'),
    categoryError: document.getElementById('monthly-cat-error'),
    categoryErrorMsg: document.getElementById('monthly-cat-error-msg'),
    catNameInput: document.getElementById('monthly-cat-name'),
    catPctInput: document.getElementById('monthly-cat-pct'),
    btnSaveCategory: document.getElementById('btn-save-monthly-cat')
};

let currentMode = 'daily';
let editingCatId = null;
let dragDropInitialized = false;

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function getCurrentMode() {
    return currentMode;
}

export function setMode(mode) {
    currentMode = mode === 'monthly' ? 'monthly' : 'daily';
    const isMonthly = currentMode === 'monthly';

    if (monthlyEls.btnModeDaily) {
        monthlyEls.btnModeDaily.setAttribute('aria-selected', String(!isMonthly));
        monthlyEls.btnModeDaily.className = !isMonthly
            ? 'rounded-xl py-1.5 px-3 text-sm font-black bg-yellow-300 text-gray-900 border-2 border-gray-800 toy-shadow-sm transition-all'
            : 'rounded-xl py-1.5 px-3 text-sm font-bold bg-transparent text-gray-600 hover:text-gray-900 border-2 border-transparent transition-all';
    }

    if (monthlyEls.btnModeMonthly) {
        monthlyEls.btnModeMonthly.setAttribute('aria-selected', String(isMonthly));
        monthlyEls.btnModeMonthly.className = isMonthly
            ? 'rounded-xl py-1.5 px-3 text-sm font-black bg-yellow-300 text-gray-900 border-2 border-gray-800 toy-shadow-sm transition-all'
            : 'rounded-xl py-1.5 px-3 text-sm font-bold bg-transparent text-gray-600 hover:text-gray-900 border-2 border-transparent transition-all';
    }

    if (isMonthly) {
        closeMenu();
        updateDrawerUI(false);
        if (els.btnOverview) els.btnOverview.classList.add('hidden');
        if (els.resetDateDisplay) els.resetDateDisplay.classList.add('hidden');
        if (monthlyEls.dailyViewContent) monthlyEls.dailyViewContent.classList.add('hidden');
        if (els.drawer) els.drawer.classList.add('hidden');
        if (monthlyEls.viewMonthly) monthlyEls.viewMonthly.classList.remove('hidden');
        renderMonthlyView();
    } else {
        if (els.btnOverview) els.btnOverview.classList.remove('hidden');
        if (els.resetDateDisplay) els.resetDateDisplay.classList.remove('hidden');
        if (monthlyEls.dailyViewContent) monthlyEls.dailyViewContent.classList.remove('hidden');
        if (els.drawer) els.drawer.classList.remove('hidden');
        if (monthlyEls.viewMonthly) monthlyEls.viewMonthly.classList.add('hidden');
        updateUI();
    }
}

export function renderMonthlyIncomeAndBanner(summary) {
    if (monthlyEls.incomeInput && document.activeElement !== monthlyEls.incomeInput) {
        monthlyEls.incomeInput.value = summary.income > 0 ? String(summary.income) : '';
    }

    const banner = monthlyEls.allocationBanner;
    if (!banner) return;

    banner.className = 'rounded-xl border-2 border-gray-800 px-3.5 py-2 text-xs sm:text-sm font-black flex items-center justify-center gap-2 text-center';

    if (summary.allocationStatus === 'exact') {
        banner.classList.add('bg-emerald-100', 'text-emerald-700');
        banner.innerHTML = `
            <i data-lucide="check-circle-2" class="w-4 h-4 shrink-0" stroke-width="3"></i>
            <span>100% Allocated</span>
        `;
    } else if (summary.allocationStatus === 'over') {
        banner.classList.add('bg-orange-100', 'text-pink-600');
        banner.innerHTML = `
            <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0" stroke-width="3"></i>
            <span>Over-allocated by ${formatPercent(summary.overAllocatedPct)} (${formatCurrency(summary.overAllocatedAmount)})</span>
        `;
    } else {
        banner.classList.add('bg-yellow-200', 'text-gray-900');
        banner.innerHTML = `
            <i data-lucide="info" class="w-4 h-4 shrink-0" stroke-width="3"></i>
            <span>Unallocated: ${formatPercent(summary.unallocatedPct)} (${formatCurrency(summary.unallocatedAmount)})</span>
        `;
    }
}

export function renderMonthlyOverview(summary) {
    if (monthlyEls.overviewHero && monthlyEls.totalLeft) {
        monthlyEls.overviewHero.classList.remove('bg-emerald-100', 'bg-orange-100', 'bg-sky-100');
        monthlyEls.totalLeft.classList.remove('text-emerald-600', 'text-orange-500', 'text-gray-800');

        if (summary.categories.length === 0 || summary.totalLeftToSpend === 0) {
            monthlyEls.overviewHero.classList.add('bg-sky-100');
            monthlyEls.totalLeft.classList.add('text-gray-800');
        } else if (summary.totalLeftToSpend > 0) {
            monthlyEls.overviewHero.classList.add('bg-emerald-100');
            monthlyEls.totalLeft.classList.add('text-emerald-600');
        } else {
            monthlyEls.overviewHero.classList.add('bg-orange-100');
            monthlyEls.totalLeft.classList.add('text-orange-500');
        }

        monthlyEls.totalLeft.textContent = formatCurrency(summary.totalLeftToSpend);
    }

    if (monthlyEls.totalAllocated) {
        monthlyEls.totalAllocated.textContent = formatCurrency(summary.totalAllocated);
    }
    if (monthlyEls.totalAllocatedPct) {
        monthlyEls.totalAllocatedPct.textContent = formatPercent(summary.totalAllocatedPct);
    }
    if (monthlyEls.totalRecurring) {
        monthlyEls.totalRecurring.textContent = formatCurrency(summary.totalRecurring);
    }

    if (monthlyEls.unallocatedLabel && monthlyEls.unallocatedValue) {
        monthlyEls.unallocatedValue.classList.remove('text-pink-600', 'text-amber-700', 'text-emerald-700', 'text-gray-800');
        if (summary.allocationStatus === 'over') {
            monthlyEls.unallocatedLabel.textContent = 'Over-allocated';
            monthlyEls.unallocatedValue.textContent = formatCurrency(summary.overAllocatedAmount);
            monthlyEls.unallocatedValue.classList.add('text-pink-600');
        } else if (summary.allocationStatus === 'exact') {
            monthlyEls.unallocatedLabel.textContent = 'Unallocated';
            monthlyEls.unallocatedValue.textContent = '$0.00';
            monthlyEls.unallocatedValue.classList.add('text-emerald-700');
        } else {
            monthlyEls.unallocatedLabel.textContent = 'Unallocated';
            monthlyEls.unallocatedValue.textContent = formatCurrency(summary.unallocatedAmount);
            monthlyEls.unallocatedValue.classList.add('text-amber-700');
        }
    }

    if (!monthlyEls.overviewCategories) return;
    monthlyEls.overviewCategories.innerHTML = '';

    if (summary.categories.length === 0) {
        monthlyEls.overviewCategories.innerHTML = `
            <div class="text-center text-xs font-bold text-gray-400 py-2">
                No monthly categories added yet.
            </div>
        `;
        return;
    }

    summary.categories.forEach(cat => {
        const row = document.createElement('div');
        row.className = 'monthly-overview-row bg-gray-50 rounded-xl border-2 border-gray-800 px-3 py-2 flex items-center justify-between gap-2';
        row.dataset.id = cat.id;

        const leftColor = cat.isOverBudget ? 'text-orange-500' : 'text-emerald-600';

        row.innerHTML = `
            <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 min-w-0">
                    <span class="font-black text-sm text-gray-800 truncate">${escapeHtml(cat.name)}</span>
                    <span class="text-[11px] font-black bg-sky-200 border border-gray-800 rounded-md px-1.5 py-0.5 text-gray-800 shrink-0">${formatPercent(cat.percentage)}</span>
                </div>
                <div class="text-[11px] font-bold text-gray-500 mt-0.5 truncate">
                    Alloc ${formatCurrency(cat.allocated)} · Rec ${formatCurrency(cat.recurringTotal)}
                </div>
            </div>
            <div class="text-right shrink-0">
                <div class="text-[10px] font-black uppercase tracking-wider text-gray-400">Left</div>
                <div class="text-sm sm:text-base font-black ${leftColor}">${formatCurrency(cat.leftToSpend)}</div>
            </div>
        `;

        monthlyEls.overviewCategories.appendChild(row);
    });
}

function buildCostRowElement(catId, cost) {
    const row = document.createElement('div');
    row.className = 'monthly-cost-row bg-gray-50 rounded-xl border-2 border-gray-800 px-3 py-2 flex items-center justify-between gap-2';
    row.dataset.costId = cost.id;

    row.innerHTML = `
        <div class="min-w-0 flex-1 flex items-center justify-between gap-2">
            <span class="cost-name font-bold text-sm text-gray-800 truncate">${escapeHtml(cost.name)}</span>
            <span class="cost-amount font-black text-sm text-gray-900 shrink-0">${formatCurrency(cost.amount)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
            <button type="button" class="btn-edit-cost p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-yellow-200 transition-colors" title="Edit cost" aria-label="Edit cost">
                <i data-lucide="pencil" class="w-3.5 h-3.5" stroke-width="2.5"></i>
            </button>
            <button type="button" class="btn-delete-cost p-1.5 rounded-lg text-gray-400 hover:text-pink-600 hover:bg-pink-50 transition-colors" title="Delete cost" aria-label="Delete cost">
                <i data-lucide="trash-2" class="w-3.5 h-3.5" stroke-width="2.5"></i>
            </button>
        </div>
    `;

    row.querySelector('.btn-delete-cost').addEventListener('click', () => {
        deleteRecurringCost(catId, cost.id);
        renderMonthlyView();
    });

    row.querySelector('.btn-edit-cost').addEventListener('click', () => {
        enterCostEditMode(row, catId, cost);
    });

    return row;
}

function enterCostEditMode(row, catId, cost) {
    row.className = 'monthly-cost-row bg-yellow-50 rounded-xl border-2 border-gray-800 p-2 flex flex-col gap-2';
    row.innerHTML = `
        <div class="flex items-center gap-2">
            <input type="text" class="edit-cost-name flex-1 min-w-0 bg-white rounded-lg border-2 border-gray-800 text-sm font-bold px-2.5 py-1.5 outline-none" value="${escapeHtml(cost.name)}" maxlength="30" placeholder="Bill name">
            <div class="relative w-24 shrink-0">
                <span class="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-black text-gray-400">$</span>
                <input type="number" class="edit-cost-amount w-full bg-white rounded-lg border-2 border-gray-800 text-sm font-black py-1.5 pl-5 pr-2 text-right outline-none" value="${cost.amount}" min="0" step="any" inputmode="decimal">
            </div>
        </div>
        <div class="flex items-center justify-end gap-1.5">
            <button type="button" class="btn-cancel-cost px-2.5 py-1 rounded-lg bg-gray-200 text-gray-800 border-2 border-gray-800 text-xs font-black">Cancel</button>
            <button type="button" class="btn-save-cost px-3 py-1 rounded-lg bg-green-400 text-gray-900 border-2 border-gray-800 text-xs font-black">Save</button>
        </div>
    `;

    const nameInput = row.querySelector('.edit-cost-name');
    const amountInput = row.querySelector('.edit-cost-amount');

    const saveEdit = () => {
        const nextName = nameInput.value.trim();
        const nextAmt = parseFloat(amountInput.value);
        if (!nextName) {
            nameInput.focus();
            return;
        }
        if (isNaN(nextAmt) || nextAmt <= 0) {
            amountInput.focus();
            return;
        }
        updateRecurringCost(catId, cost.id, nextName, nextAmt);
        renderMonthlyView();
    };

    row.querySelector('.btn-save-cost').addEventListener('click', saveEdit);
    row.querySelector('.btn-cancel-cost').addEventListener('click', () => renderMonthlyView());

    nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            amountInput.focus();
        } else if (e.key === 'Escape') {
            renderMonthlyView();
        }
    });

    amountInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            saveEdit();
        } else if (e.key === 'Escape') {
            renderMonthlyView();
        }
    });

    nameInput.focus();
}

export function renderMonthlyCategories(summary) {
    const hasCategories = summary.categories.length > 0;

    if (monthlyEls.emptyState) {
        monthlyEls.emptyState.classList.toggle('hidden', hasCategories);
    }
    if (monthlyEls.reorderHint) {
        monthlyEls.reorderHint.classList.toggle('hidden', summary.categories.length < 2);
    }
    if (!monthlyEls.categoriesList) return;

    monthlyEls.categoriesList.innerHTML = '';

    summary.categories.forEach(cat => {
        const card = document.createElement('div');
        card.className = 'monthly-category-card bg-white rounded-3xl toy-border toy-shadow p-4 flex flex-col gap-3';
        card.dataset.id = cat.id;
        card.dataset.overBudget = String(cat.isOverBudget);

        const stripBg = cat.isOverBudget ? 'bg-orange-100' : 'bg-sky-50';
        const leftColor = cat.isOverBudget ? 'text-pink-600' : 'text-emerald-600';
        const barColor = cat.isOverBudget
            ? 'bg-pink-500'
            : (cat.usagePercent >= 80 ? 'bg-yellow-400' : 'bg-green-400');

        card.innerHTML = `
            <!-- Card Header -->
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                    <div class="drag-handle cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-700 p-1 rounded-lg flex items-center justify-center select-none touch-none shrink-0" title="Drag to reorder" aria-label="Drag to reorder">
                        <i data-lucide="grip-vertical" class="w-4 h-4" stroke-width="2.5"></i>
                    </div>
                    <h3 class="monthly-cat-name font-black text-lg text-gray-900 truncate">${escapeHtml(cat.name)}</h3>
                    <span class="monthly-cat-pct-badge text-xs font-black bg-yellow-300 border-2 border-gray-800 rounded-lg px-2 py-0.5 text-gray-900 shrink-0">${formatPercent(cat.percentage)}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" class="btn-edit-monthly-cat p-1.5 rounded-xl bg-gray-100 hover:bg-yellow-200 border-2 border-gray-800 text-gray-700 transition-colors" title="Edit category" aria-label="Edit category">
                        <i data-lucide="pencil" class="w-4 h-4" stroke-width="2.5"></i>
                    </button>
                    <button type="button" class="btn-delete-monthly-cat p-1.5 rounded-xl bg-gray-100 hover:bg-pink-100 border-2 border-gray-800 text-pink-600 transition-colors" title="Delete category" aria-label="Delete category">
                        <i data-lucide="trash-2" class="w-4 h-4" stroke-width="2.5"></i>
                    </button>
                </div>
            </div>

            <!-- Metrics & Progress Strip -->
            <div class="monthly-cat-metrics ${stripBg} rounded-2xl border-2 border-gray-800 p-3 flex flex-col gap-2">
                <div class="grid grid-cols-3 gap-2 text-center">
                    <div class="min-w-0">
                        <div class="text-[10px] font-black uppercase tracking-wider text-gray-500">Allocated</div>
                        <div class="monthly-cat-allocated text-sm font-black text-gray-900 truncate">${formatCurrency(cat.allocated)}</div>
                    </div>
                    <div class="min-w-0">
                        <div class="text-[10px] font-black uppercase tracking-wider text-gray-500">Recurring</div>
                        <div class="monthly-cat-recurring text-sm font-black text-gray-900 truncate">${formatCurrency(cat.recurringTotal)}</div>
                    </div>
                    <div class="min-w-0">
                        <div class="text-[10px] font-black uppercase tracking-wider text-gray-500">Left to Spend</div>
                        <div class="monthly-cat-left text-sm font-black ${leftColor} truncate">${formatCurrency(cat.leftToSpend)}</div>
                    </div>
                </div>
                <div class="w-full h-3 bg-white rounded-full border-2 border-gray-800 overflow-hidden">
                    <div class="h-full ${barColor} transition-all duration-200" style="width: ${cat.usagePercent}%"></div>
                </div>
                ${cat.isOverBudget ? `
                    <div class="text-[11px] font-black text-pink-600 flex items-center justify-center gap-1">
                        <i data-lucide="alert-circle" class="w-3.5 h-3.5 shrink-0" stroke-width="2.5"></i>
                        <span>Over budget by ${formatCurrency(Math.abs(cat.leftToSpend))}</span>
                    </div>
                ` : ''}
            </div>

            <!-- Recurring Costs List -->
            <div class="flex flex-col gap-2">
                <div class="flex items-center justify-between px-0.5">
                    <span class="text-[11px] font-black uppercase tracking-wider text-gray-500">Recurring Costs</span>
                    <span class="text-[11px] font-bold text-gray-400">${cat.costs.length} ${cat.costs.length === 1 ? 'item' : 'items'}</span>
                </div>
                <div class="monthly-costs-list flex flex-col gap-1.5"></div>
            </div>

            <!-- Inline Add Cost Form -->
            <form class="monthly-add-cost-form flex flex-col gap-1.5 pt-1 border-t-2 border-gray-100">
                <div class="flex items-center gap-2">
                    <input type="text" class="monthly-cost-name-input flex-1 min-w-0 bg-gray-50 focus:bg-white rounded-xl border-2 border-gray-800 text-sm font-bold px-3 py-2 outline-none" placeholder="Bill name (e.g. Rent)" maxlength="30">
                    <div class="relative w-24 shrink-0">
                        <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-gray-400">$</span>
                        <input type="number" class="monthly-cost-amount-input w-full bg-gray-50 focus:bg-white rounded-xl border-2 border-gray-800 text-sm font-black py-2 pl-5 pr-2 text-right outline-none" placeholder="0" min="0" step="any" inputmode="decimal">
                    </div>
                    <button type="submit" class="btn-add-monthly-cost bg-green-400 hover:bg-green-300 text-gray-900 rounded-xl border-2 border-gray-800 toy-shadow-sm toy-interactive-sm px-3 py-2 text-xs font-black shrink-0">
                        Add
                    </button>
                </div>
                <div class="monthly-cost-error text-xs font-bold text-pink-600 hidden px-1"></div>
            </form>
        `;

        // Populate recurring costs
        const costsContainer = card.querySelector('.monthly-costs-list');
        if (cat.costs.length === 0) {
            costsContainer.innerHTML = `<div class="text-xs font-bold text-gray-400 italic px-1">No recurring bills yet.</div>`;
        } else {
            cat.costs.forEach(cost => {
                costsContainer.appendChild(buildCostRowElement(cat.id, cost));
            });
        }

        // Category edit & delete
        card.querySelector('.btn-edit-monthly-cat').addEventListener('click', () => {
            openMonthlyCategoryModal(cat.id);
        });

        card.querySelector('.btn-delete-monthly-cat').addEventListener('click', () => {
            openCustomConfirm({
                title: 'Delete Category?',
                message: `This will remove "${cat.name}" and its recurring costs from your monthly plan.`,
                confirmLabel: 'Delete',
                onConfirm: () => {
                    deleteMonthlyCategory(cat.id);
                    renderMonthlyView();
                }
            });
        });

        // Inline Add Cost handler
        const addForm = card.querySelector('.monthly-add-cost-form');
        const costNameInput = card.querySelector('.monthly-cost-name-input');
        const costAmountInput = card.querySelector('.monthly-cost-amount-input');
        const costErrorEl = card.querySelector('.monthly-cost-error');

        addForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const costName = costNameInput.value.trim();
            const costAmount = parseFloat(costAmountInput.value);

            if (!costName) {
                costErrorEl.textContent = 'Enter a recurring cost name.';
                costErrorEl.classList.remove('hidden');
                costNameInput.focus();
                return;
            }
            if (isNaN(costAmount) || costAmount <= 0) {
                costErrorEl.textContent = 'Amount must be > 0.';
                costErrorEl.classList.remove('hidden');
                costAmountInput.focus();
                return;
            }

            costErrorEl.classList.add('hidden');
            addRecurringCost(cat.id, costName, costAmount);
            renderMonthlyView();
        });

        monthlyEls.categoriesList.appendChild(card);
    });
}

export function renderMonthlyView() {
    const summary = getMonthlySummary();
    renderMonthlyIncomeAndBanner(summary);
    renderMonthlyOverview(summary);
    renderMonthlyCategories(summary);

    if (window.lucide) {
        window.lucide.createIcons();
    }
}

export function openMonthlyCategoryModal(catId = null) {
    if (!monthlyEls.modalCategory || !monthlyEls.modalCategoryContent) return;
    editingCatId = catId;

    if (catId) {
        const cat = monthlyState.categories.find(c => c.id === catId);
        if (!cat) return;
        monthlyEls.categoryModalTitle.textContent = 'Edit Category';
        monthlyEls.btnSaveCategory.textContent = 'Save Changes';
        monthlyEls.catNameInput.value = cat.name;
        monthlyEls.catPctInput.value = String(cat.percentage);
    } else {
        monthlyEls.categoryModalTitle.textContent = 'Add Category';
        monthlyEls.btnSaveCategory.textContent = 'Add Category';
        monthlyEls.catNameInput.value = '';
        monthlyEls.catPctInput.value = '';
    }

    monthlyEls.modalCategory.classList.remove('opacity-0', 'pointer-events-none');
    monthlyEls.modalCategoryContent.classList.remove('scale-90');
    monthlyEls.modalCategoryContent.classList.add('scale-100');
    setTimeout(() => monthlyEls.catNameInput.focus(), 150);
}

export function closeMonthlyCategoryModal() {
    if (!monthlyEls.modalCategory || !monthlyEls.modalCategoryContent) return;
    editingCatId = null;
    monthlyEls.modalCategory.classList.add('opacity-0', 'pointer-events-none');
    monthlyEls.modalCategoryContent.classList.remove('scale-100');
    monthlyEls.modalCategoryContent.classList.add('scale-90');
}

function handleSaveMonthlyCategory() {
    const name = monthlyEls.catNameInput.value.trim();
    const pct = parseFloat(monthlyEls.catPctInput.value);

    if (!name) {
        monthlyEls.categoryErrorMsg.textContent = 'Enter a category name!';
        showError(monthlyEls.categoryError);
        monthlyEls.catNameInput.focus();
        return;
    }

    if (isNaN(pct) || pct < 0) {
        monthlyEls.categoryErrorMsg.textContent = 'Percentage must be >= 0!';
        showError(monthlyEls.categoryError);
        monthlyEls.catPctInput.focus();
        return;
    }

    if (editingCatId) {
        updateMonthlyCategory(editingCatId, name, pct);
    } else {
        addMonthlyCategory(name, pct);
    }

    closeMonthlyCategoryModal();
    renderMonthlyView();
}

function initMonthlyDragDrop() {
    if (dragDropInitialized || !monthlyEls.categoriesList) return;
    dragDropInitialized = true;

    const container = monthlyEls.categoriesList;
    let draggedItem = null;

    container.addEventListener('pointerdown', (e) => {
        const handle = e.target.closest('.drag-handle');
        if (!handle) return;

        const card = handle.closest('.monthly-category-card');
        if (!card) return;

        e.preventDefault();
        draggedItem = card;

        try {
            handle.setPointerCapture(e.pointerId);
        } catch (_) {}

        let startPointerY = e.clientY;
        const initialRowRect = draggedItem.getBoundingClientRect();
        let initialRowTop = initialRowRect.top;
        const itemHeight = initialRowRect.height;

        draggedItem.classList.remove('is-dropping');
        draggedItem.classList.add('is-dragging');
        draggedItem.style.transform = 'translateY(0px) scale(1.02) rotate(-0.8deg)';

        function onPointerMove(moveEvent) {
            if (!draggedItem) return;
            moveEvent.preventDefault();

            const containerBox = container.getBoundingClientRect();
            const rawDeltaY = moveEvent.clientY - startPointerY;
            const minDeltaY = containerBox.top - 4 - initialRowTop;
            const maxDeltaY = containerBox.bottom + 24 - (initialRowTop + itemHeight);
            const clampedDeltaY = Math.max(minDeltaY, Math.min(maxDeltaY, rawDeltaY));

            draggedItem.style.transform = `translateY(${clampedDeltaY}px) scale(1.02) rotate(-0.8deg)`;

            const currentVisualCenterY = initialRowTop + itemHeight / 2 + clampedDeltaY;
            const allCards = [...container.querySelectorAll('.monthly-category-card')];
            const siblingCards = allCards.filter(r => r !== draggedItem);

            let afterElement = null;
            for (const sibling of siblingCards) {
                const style = window.getComputedStyle(sibling);
                const matrix = new DOMMatrixReadOnly(style.transform);
                const trueTop = sibling.getBoundingClientRect().top - matrix.m42;
                const mid = trueTop + sibling.offsetHeight / 2;

                if (currentVisualCenterY < mid) {
                    afterElement = sibling;
                    break;
                }
            }

            const currentNextSibling = draggedItem.nextElementSibling;
            const wouldChange = afterElement ? (currentNextSibling !== afterElement) : (currentNextSibling !== null);

            if (wouldChange) {
                const prevRects = new Map();
                siblingCards.forEach(r => prevRects.set(r, r.getBoundingClientRect().top));

                const oldDomTop = draggedItem.getBoundingClientRect().top;

                if (afterElement) {
                    container.insertBefore(draggedItem, afterElement);
                } else {
                    container.appendChild(draggedItem);
                }

                const newDomTop = draggedItem.getBoundingClientRect().top;
                const domDelta = newDomTop - oldDomTop;

                startPointerY += domDelta;
                initialRowTop += domDelta;
                const updatedMinDeltaY = containerBox.top - 4 - initialRowTop;
                const updatedMaxDeltaY = containerBox.bottom + 24 - (initialRowTop + itemHeight);
                const updatedDeltaY = moveEvent.clientY - startPointerY;
                const updatedClampedDeltaY = Math.max(updatedMinDeltaY, Math.min(updatedMaxDeltaY, updatedDeltaY));
                draggedItem.style.transform = `translateY(${updatedClampedDeltaY}px) scale(1.02) rotate(-0.8deg)`;

                siblingCards.forEach(sibling => {
                    const prevTop = prevRects.get(sibling);
                    const newTop = sibling.getBoundingClientRect().top;
                    const diff = prevTop - newTop;

                    if (diff !== 0) {
                        sibling.style.transition = 'none';
                        sibling.style.transform = `translateY(${diff}px)`;
                        sibling.offsetHeight; // Force reflow
                        sibling.style.transition = '';
                        sibling.style.transform = '';
                    }
                });
            }
        }

        function onPointerUp(upEvent) {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);
            window.removeEventListener('blur', onPointerUp);

            if (upEvent && upEvent.pointerId) {
                try {
                    if (handle.hasPointerCapture && handle.hasPointerCapture(upEvent.pointerId)) {
                        handle.releasePointerCapture(upEvent.pointerId);
                    }
                } catch (_) {}
            }

            if (!draggedItem) return;
            const landingItem = draggedItem;
            draggedItem = null;

            landingItem.classList.remove('is-dragging');
            landingItem.classList.add('is-dropping');
            landingItem.style.transform = 'translateY(0px) scale(1) rotate(0deg)';

            setTimeout(() => {
                landingItem.classList.remove('is-dropping');
                landingItem.style.transform = '';
            }, 200);

            const orderedIds = [...container.querySelectorAll('.monthly-category-card')].map(el => el.dataset.id);
            reorderMonthlyCategories(orderedIds);
            renderMonthlyOverview(getMonthlySummary());
        }

        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
        window.addEventListener('blur', onPointerUp);
    });
}

export function initMonthly() {
    loadMonthlyData();

    if (monthlyEls.btnModeDaily) {
        monthlyEls.btnModeDaily.addEventListener('click', () => setMode('daily'));
    }
    if (monthlyEls.btnModeMonthly) {
        monthlyEls.btnModeMonthly.addEventListener('click', () => setMode('monthly'));
    }

    if (monthlyEls.incomeInput) {
        monthlyEls.incomeInput.addEventListener('input', () => {
            const raw = monthlyEls.incomeInput.value.trim();
            const val = raw === '' ? 0 : parseFloat(raw);
            setMonthlyIncome(!isNaN(val) && val >= 0 ? val : 0);
            renderMonthlyView();
        });
    }

    if (monthlyEls.btnAddCategory) {
        monthlyEls.btnAddCategory.addEventListener('click', () => openMonthlyCategoryModal());
    }
    if (monthlyEls.btnAddCategoryEmpty) {
        monthlyEls.btnAddCategoryEmpty.addEventListener('click', () => openMonthlyCategoryModal());
    }

    if (monthlyEls.btnCloseCategoryModal) {
        monthlyEls.btnCloseCategoryModal.addEventListener('click', closeMonthlyCategoryModal);
    }
    if (monthlyEls.btnSaveCategory) {
        monthlyEls.btnSaveCategory.addEventListener('click', handleSaveMonthlyCategory);
    }
    if (monthlyEls.modalCategory) {
        monthlyEls.modalCategory.addEventListener('click', (e) => {
            if (e.target === monthlyEls.modalCategory) closeMonthlyCategoryModal();
        });
    }
    if (monthlyEls.catNameInput) {
        monthlyEls.catNameInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                monthlyEls.catPctInput.focus();
            }
        });
    }
    if (monthlyEls.catPctInput) {
        monthlyEls.catPctInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveMonthlyCategory();
            }
        });
    }

    if (monthlyEls.btnReset) {
        monthlyEls.btnReset.addEventListener('click', () => {
            openCustomConfirm({
                title: 'Reset Monthly Plan?',
                message: 'This will clear your monthly income, categories, and recurring costs. Your daily budget will not be affected.',
                confirmLabel: 'Reset Plan',
                onConfirm: () => {
                    resetMonthlyData();
                    if (monthlyEls.incomeInput) monthlyEls.incomeInput.value = '';
                    renderMonthlyView();
                }
            });
        });
    }

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeMonthlyCategoryModal();
        }
    });

    initMonthlyDragDrop();
}
