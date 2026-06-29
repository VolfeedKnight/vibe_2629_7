const EXCHANGE_STORAGE_KEY = "koreaEximExchangeApiKey";
const EXCHANGE_CACHE_KEY = "koreaEximExchangeCache";
const EXCHANGE_API_BASE_URL = "https://oapi.koreaexim.go.kr/site/program/financial/exchangeJSON";
const EXCHANGE_CURRENCIES = {
  USD: { label: "미국 달러", unit: 1 },
  "JPY(100)": { label: "일본 엔화", unit: 100 },
  CNH: { label: "중국 위안화", unit: 1 },
  EUR: { label: "유로", unit: 1 }
};

const exchangeApiKeyInput = document.querySelector("#exchangeApiKey");
const saveExchangeKeyBtn = document.querySelector("#saveExchangeKeyBtn");
const clearExchangeKeyBtn = document.querySelector("#clearExchangeKeyBtn");
const exchangeDateA = document.querySelector("#exchangeDateA");
const exchangeDateB = document.querySelector("#exchangeDateB");
const exchangeCurrency = document.querySelector("#exchangeCurrency");
const exchangeAmount = document.querySelector("#exchangeAmount");
const exchangeDirection = document.querySelector("#exchangeDirection");
const loadExchangeBtn = document.querySelector("#loadExchangeBtn");
const exchangeStatusText = document.querySelector("#exchangeStatusText");
const exchangeDateALabel = document.querySelector("#exchangeDateALabel");
const exchangeDateBLabel = document.querySelector("#exchangeDateBLabel");
const exchangeRateA = document.querySelector("#exchangeRateA");
const exchangeRateB = document.querySelector("#exchangeRateB");
const exchangeCalcA = document.querySelector("#exchangeCalcA");
const exchangeCalcB = document.querySelector("#exchangeCalcB");
const exchangeDiff = document.querySelector("#exchangeDiff");
const exchangeDiffText = document.querySelector("#exchangeDiffText");
const exchangeTableBody = document.querySelector("#exchangeTableBody");

initExchangeCalculator();

function initExchangeCalculator() {
  if (!exchangeApiKeyInput) return;

  exchangeApiKeyInput.value = localStorage.getItem(EXCHANGE_STORAGE_KEY) || "";

  const today = new Date();
  exchangeDateA.value = formatExchangeDateInput(today);
  exchangeDateB.value = formatExchangeDateInput(addExchangeDays(today, -1));

  saveExchangeKeyBtn.addEventListener("click", saveExchangeApiKey);
  clearExchangeKeyBtn.addEventListener("click", clearExchangeApiKey);
  loadExchangeBtn.addEventListener("click", loadAndCalculateExchange);

  if (exchangeApiKeyInput.value) {
    exchangeStatusText.textContent = "저장된 API Key가 있습니다.";
  }
}

function saveExchangeApiKey() {
  const key = exchangeApiKeyInput.value.trim();

  if (!key) {
    alert("API Key를 입력해 주세요.");
    return;
  }

  localStorage.setItem(EXCHANGE_STORAGE_KEY, key);
  exchangeStatusText.textContent = "API Key를 저장했습니다.";
}

function clearExchangeApiKey() {
  localStorage.removeItem(EXCHANGE_STORAGE_KEY);
  exchangeApiKeyInput.value = "";
  exchangeStatusText.textContent = "API Key를 삭제했습니다.";
}

async function loadAndCalculateExchange() {
  const apiKey = exchangeApiKeyInput.value.trim() || localStorage.getItem(EXCHANGE_STORAGE_KEY);

  if (!apiKey) {
    alert("한국수출입은행 API Key를 먼저 입력해 주세요.");
    return;
  }

  if (!exchangeDateA.value || !exchangeDateB.value) {
    alert("비교할 날짜 2개를 선택해 주세요.");
    return;
  }

  saveExchangeApiKey();
  setExchangeLoading(true);

  try {
    const [ratesA, ratesB] = await Promise.all([
      fetchExchangeRates(apiKey, exchangeDateA.value),
      fetchExchangeRates(apiKey, exchangeDateB.value)
    ]);

    const currency = exchangeCurrency.value;
    const rateA = findExchangeRate(ratesA, currency);
    const rateB = findExchangeRate(ratesB, currency);

    if (!rateA || !rateB) {
      throw new Error("선택한 통화의 환율 데이터를 찾지 못했습니다. 휴일 또는 미고시 날짜일 수 있습니다.");
    }

    renderExchangeResult(rateA, rateB);
    exchangeStatusText.textContent = "환율 조회 완료";
  } catch (error) {
    console.error(error);
    exchangeStatusText.textContent = "환율 조회 실패";
    exchangeTableBody.innerHTML = `<tr><td colspan="6">${escapeExchangeHtml(error.message || "환율 정보를 불러오지 못했습니다.")}</td></tr>`;
  } finally {
    setExchangeLoading(false);
  }
}

async function fetchExchangeRates(apiKey, dateValue) {
  const searchDate = dateValue.replaceAll("-", "");
  const cacheKey = `${searchDate}`;
  const cache = loadExchangeCache();

  if (cache[cacheKey]) {
    return cache[cacheKey];
  }

  const url = new URL(EXCHANGE_API_BASE_URL);
  url.search = new URLSearchParams({
    authkey: apiKey,
    searchdate: searchDate,
    data: "AP01"
  });

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`API 요청 실패: ${response.status}`);
  }

  const data = await response.json();

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`${dateValue} 환율 데이터가 없습니다. 주말/공휴일 또는 고시 전 날짜일 수 있습니다.`);
  }

  cache[cacheKey] = data;
  saveExchangeCache(cache);
  return data;
}

function findExchangeRate(rates, currencyCode) {
  const aliases = {
    USD: ["USD"],
    "JPY(100)": ["JPY(100)", "JPY"],
    CNH: ["CNH", "CNY"],
    EUR: ["EUR"]
  };

  return rates.find(item => aliases[currencyCode].includes(item.cur_unit));
}

function renderExchangeResult(rateA, rateB) {
  const amount = Number(exchangeAmount.value || 0);
  const direction = exchangeDirection.value;
  const currency = exchangeCurrency.value;

  const valueA = parseExchangeNumber(rateA.deal_bas_r);
  const valueB = parseExchangeNumber(rateB.deal_bas_r);
  const calcA = calculateExchange(amount, valueA, currency, direction);
  const calcB = calculateExchange(amount, valueB, currency, direction);
  const diffValue = valueB - valueA;
  const diffPercent = valueA ? (diffValue / valueA) * 100 : 0;

  exchangeDateALabel.textContent = `${exchangeDateA.value} 기준`;
  exchangeDateBLabel.textContent = `${exchangeDateB.value} 기준`;
  exchangeRateA.textContent = `${formatExchangeMoney(valueA)} KRW`;
  exchangeRateB.textContent = `${formatExchangeMoney(valueB)} KRW`;
  exchangeCalcA.textContent = buildCalculationText(calcA, direction, currency, amount);
  exchangeCalcB.textContent = buildCalculationText(calcB, direction, currency, amount);

  const diffClass = diffValue > 0 ? "exchange-up" : diffValue < 0 ? "exchange-down" : "exchange-neutral";
  const diffSign = diffValue > 0 ? "+" : "";
  exchangeDiff.className = diffClass;
  exchangeDiff.textContent = `${diffSign}${formatExchangeMoney(diffValue)} KRW`;
  exchangeDiffText.textContent = `${exchangeDateA.value} 대비 ${exchangeDateB.value}: ${diffSign}${diffPercent.toFixed(2)}%`;

  exchangeTableBody.innerHTML = [rateA, rateB].map((rate, index) => {
    const date = index === 0 ? exchangeDateA.value : exchangeDateB.value;
    const value = index === 0 ? valueA : valueB;
    const calc = index === 0 ? calcA : calcB;

    return `
      <tr>
        <td>${date}</td>
        <td>${escapeExchangeHtml(rate.cur_nm)} (${escapeExchangeHtml(rate.cur_unit)})</td>
        <td>${formatExchangeMoney(value)} KRW</td>
        <td>${escapeExchangeHtml(rate.ttb || "-")}</td>
        <td>${escapeExchangeHtml(rate.tts || "-")}</td>
        <td>${buildCalculationText(calc, direction, currency, amount)}</td>
      </tr>
    `;
  }).join("");
}

function calculateExchange(amount, rate, currency, direction) {
  const unit = EXCHANGE_CURRENCIES[currency]?.unit || 1;

  if (direction === "foreignToKrw") {
    return amount * (rate / unit);
  }

  return rate ? amount / (rate / unit) : 0;
}

function buildCalculationText(result, direction, currency, amount) {
  const currencyLabel = EXCHANGE_CURRENCIES[currency]?.label || currency;

  if (direction === "foreignToKrw") {
    return `${formatExchangeMoney(amount)} ${currencyLabel} → ${formatExchangeMoney(result)} KRW`;
  }

  return `${formatExchangeMoney(amount)} KRW → ${formatExchangeMoney(result)} ${currencyLabel}`;
}

function parseExchangeNumber(value) {
  return Number(String(value || "0").replaceAll(",", ""));
}

function formatExchangeMoney(value) {
  if (!Number.isFinite(Number(value))) return "-";

  return Number(value).toLocaleString("ko-KR", {
    maximumFractionDigits: 4
  });
}

function setExchangeLoading(isLoading) {
  loadExchangeBtn.disabled = isLoading;
  loadExchangeBtn.textContent = isLoading ? "조회 중..." : "환율 조회 및 계산";
}

function loadExchangeCache() {
  try {
    return JSON.parse(localStorage.getItem(EXCHANGE_CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveExchangeCache(cache) {
  localStorage.setItem(EXCHANGE_CACHE_KEY, JSON.stringify(cache));
}

function formatExchangeDateInput(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addExchangeDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function escapeExchangeHtml(text) {
  return String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}
