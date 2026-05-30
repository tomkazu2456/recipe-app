const API_KEY = '';

const ingredientInput = document.getElementById('ingredient-input');
const addBtn = document.getElementById('add-btn');
const tagContainer = document.getElementById('tag-container');
const suggestBtn = document.getElementById('suggest-btn');
const clearBtn = document.getElementById('clear-btn');
const inputError = document.getElementById('input-error');
const loadingSpinner = document.getElementById('loading-spinner');
const apiError = document.getElementById('api-error');
const apiErrorMessage = document.getElementById('api-error-message');
const resultSection = document.getElementById('result-section');
const cardGrid = document.getElementById('card-grid');
const matchInfo = document.getElementById('match-info');
const emptyState = document.getElementById('empty-state');
const modalOverlay = document.getElementById('modal-overlay');
const modalTitle = document.getElementById('modal-title');
const modalDescription = document.getElementById('modal-description');
const modalIngredients = document.getElementById('modal-ingredients');
const modalSeasonings = document.getElementById('modal-seasonings');
const modalSteps = document.getElementById('modal-steps');
const modalMissingSection = document.getElementById('modal-missing-section');
const modalMissing = document.getElementById('modal-missing');

let ingredients = [];
let currentRecipes = [];

function addIngredients() {
  const raw = ingredientInput.value.trim();
  if (!raw) {
    showInputError('食材を入力してください');
    return;
  }
  const items = raw.split(/[、,，\s]+/).map(s => s.trim()).filter(Boolean);
  const added = [];
  items.forEach(item => {
    if (!ingredients.includes(item)) {
      ingredients.push(item);
      added.push(item);
    }
  });
  if (added.length === 0) {
    showInputError('すでに追加されています');
    return;
  }
  clearInputError();
  ingredientInput.value = '';
  renderTags();
  updateSuggestBtn();
}

function showInputError(msg) {
  inputError.textContent = msg;
}

function clearInputError() {
  inputError.textContent = '';
}

function renderTags() {
  tagContainer.innerHTML = '';
  ingredients.forEach((item, idx) => {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.innerHTML = `${item}<button class="tag-remove" aria-label="${item}を削除" data-idx="${idx}">×</button>`;
    tagContainer.appendChild(tag);
  });
  tagContainer.querySelectorAll('.tag-remove').forEach(btn => {
    btn.addEventListener('click', () => {
      ingredients.splice(Number(btn.dataset.idx), 1);
      renderTags();
      updateSuggestBtn();
    });
  });
}

function updateSuggestBtn() {
  suggestBtn.disabled = ingredients.length === 0;
}

function clearAll() {
  ingredients = [];
  ingredientInput.value = '';
  clearInputError();
  renderTags();
  updateSuggestBtn();
  resultSection.hidden = true;
  emptyState.hidden = true;
  apiError.hidden = true;
}

function showApiError(msg) {
  apiError.hidden = false;
  apiErrorMessage.textContent = msg;
  resultSection.hidden = true;
  emptyState.hidden = true;
}

async function suggestMenus() {
  if (!API_KEY) {
    showApiError('APIキーが設定されていません。script.js の API_KEY に Anthropic API キーを入力してください。');
    return;
  }

  apiError.hidden = true;
  resultSection.hidden = true;
  emptyState.hidden = true;
  loadingSpinner.hidden = false;
  suggestBtn.disabled = true;

  const prompt = `あなたはプロの料理家です。以下の食材を使って、家庭で作れる美味しい献立を3つ提案してください。

【今ある食材】
${ingredients.join('、')}

【ルール】
- 意外な組み合わせや、食材の旨みを引き出す工夫を大切にしてください
- 調味料は日本の一般家庭にあるもの（醤油・みりん・砂糖・塩・酢・味噌・料理酒・ごま油・だし・マヨネーズ・ケチャップ・オリーブオイル・バター・小麦粉・片栗粉・鶏がらスープの素・白だし等）のみ使用してください
- 各献立は以下のJSON形式で返してください

必ず以下のJSON配列のみを返してください（コードブロック不要、説明文不要）：
[
  {
    "name": "料理名",
    "description": "一言で料理の魅力を表現（40字以内）",
    "ingredients": [
      {"name": "食材名", "amount": "分量（2人前）"}
    ],
    "seasonings": ["調味料1", "調味料2"],
    "steps": ["手順1", "手順2", "手順3"],
    "missingIngredients": ["買い足す食材（なければ空配列）"]
  }
]`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-calls': 'true'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }]
      }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const msg = errData?.error?.message || `HTTPエラー ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data?.content?.[0]?.text || '';

    let recipes;
    try {
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (!jsonMatch) throw new Error('JSONが見つかりませんでした');
      recipes = JSON.parse(jsonMatch[0]);
    } catch {
      throw new Error('AIの返答を解析できませんでした。再度お試しください。');
    }

    if (!Array.isArray(recipes) || recipes.length === 0) {
      loadingSpinner.hidden = true;
      emptyState.hidden = false;
      return;
    }

    currentRecipes = recipes;
    renderCards(recipes);
    matchInfo.textContent = `${ingredients.join('・')} を使った献立 ${recipes.length}件`;
    resultSection.hidden = false;

  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      showApiError('タイムアウトしました（10秒）。通信環境を確認して再度お試しください。');
    } else {
      showApiError(err.message || '予期しないエラーが発生しました');
    }
  } finally {
    loadingSpinner.hidden = true;
    suggestBtn.disabled = ingredients.length === 0;
  }
}

function renderCards(recipes) {
  cardGrid.innerHTML = '';
  const emojis = ['🍜', '🍳', '🥘'];
  recipes.forEach((recipe, idx) => {
    const card = document.createElement('div');
    card.className = 'recipe-card';
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${recipe.name}の詳細を見る`);
    card.innerHTML = `
      <div class="card-emoji">${emojis[idx] || '🍽️'}</div>
      <h3 class="card-title">${escapeHtml(recipe.name)}</h3>
      <p class="card-description">${escapeHtml(recipe.description || '')}</p>
      <div class="card-footer">
        <span class="card-ingredients-count">食材 ${recipe.ingredients?.length ?? 0}種</span>
        <span class="card-steps-count">工程 ${recipe.steps?.length ?? 0}ステップ</span>
      </div>
    `;
    card.addEventListener('click', () => openModal(idx));
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openModal(idx); });
    cardGrid.appendChild(card);
  });
}

function openModal(idx) {
  const recipe = currentRecipes[idx];
  if (!recipe) return;

  modalTitle.textContent = recipe.name;
  modalDescription.textContent = recipe.description || '';

  modalIngredients.innerHTML = (recipe.ingredients || [])
    .map(i => `<li><span class="ingredient-name">${escapeHtml(i.name)}</span><span class="ingredient-amount">${escapeHtml(i.amount)}</span></li>`)
    .join('');

  modalSeasonings.innerHTML = (recipe.seasonings || [])
    .map(s => `<span class="seasoning-tag">${escapeHtml(s)}</span>`)
    .join('');

  modalSteps.innerHTML = (recipe.steps || [])
    .map(s => `<li>${escapeHtml(s)}</li>`)
    .join('');

  const missing = recipe.missingIngredients || [];
  if (missing.length > 0) {
    modalMissing.innerHTML = missing.map(m => `<span class="missing-tag">${escapeHtml(m)}</span>`).join('');
    modalMissingSection.hidden = false;
  } else {
    modalMissingSection.hidden = true;
  }

  modalOverlay.hidden = false;
  document.body.style.overflow = 'hidden';
  document.getElementById('modal-close').focus();
}

function closeModal() {
  modalOverlay.hidden = true;
  document.body.style.overflow = '';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

addBtn.addEventListener('click', addIngredients);
ingredientInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') addIngredients();
});
suggestBtn.addEventListener('click', suggestMenus);
clearBtn.addEventListener('click', clearAll);

modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) closeModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !modalOverlay.hidden) closeModal();
});
