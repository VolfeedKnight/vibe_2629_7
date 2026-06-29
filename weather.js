const WEATHER_REFRESH_INTERVAL = 5 * 60 * 1000;

const seoulAreas = [
  { name: "은평구", lat: 37.6176, lon: 126.9227 },
  { name: "서대문구", lat: 37.5791, lon: 126.9368 },
  { name: "마포구", lat: 37.5638, lon: 126.9084 },
  { name: "종로구", lat: 37.5735, lon: 126.9788 },
  { name: "중구", lat: 37.5636, lon: 126.9976 },
  { name: "용산구", lat: 37.5326, lon: 126.9900 },
  { name: "성북구", lat: 37.5894, lon: 127.0167 },
  { name: "강북구", lat: 37.6396, lon: 127.0257 },
  { name: "도봉구", lat: 37.6688, lon: 127.0471 },
  { name: "노원구", lat: 37.6542, lon: 127.0568 },
  { name: "동대문구", lat: 37.5744, lon: 127.0396 },
  { name: "성동구", lat: 37.5633, lon: 127.0369 },
  { name: "광진구", lat: 37.5385, lon: 127.0823 },
  { name: "중랑구", lat: 37.6063, lon: 127.0925 },
  { name: "강서구", lat: 37.5509, lon: 126.8495 },
  { name: "양천구", lat: 37.5169, lon: 126.8665 },
  { name: "구로구", lat: 37.4955, lon: 126.8877 },
  { name: "영등포구", lat: 37.5264, lon: 126.8963 },
  { name: "금천구", lat: 37.4569, lon: 126.8955 },
  { name: "동작구", lat: 37.5124, lon: 126.9393 },
  { name: "관악구", lat: 37.4784, lon: 126.9516 },
  { name: "서초구", lat: 37.4837, lon: 127.0324 },
  { name: "강남구", lat: 37.5172, lon: 127.0473 },
  { name: "송파구", lat: 37.5145, lon: 127.1059 },
  { name: "강동구", lat: 37.5301, lon: 127.1238 }
];

let weatherDataByArea = new Map();
let selectedWeatherArea = "중구";
let weatherRefreshTimer = null;
let seoulLeafletMap = null;
let weatherMarkers = new Map();

const seoulMap = document.querySelector("#seoulMap");
const weatherTableBody = document.querySelector("#weatherTableBody");
const selectedAreaTitle = document.querySelector("#selectedAreaTitle");
const selectedWeatherCard = document.querySelector("#selectedWeatherCard");
const weatherUpdatedText = document.querySelector("#weatherUpdatedText");
const refreshWeatherBtn = document.querySelector("#refreshWeatherBtn");

initWeather();

function initWeather() {
  if (!seoulMap) return;

  initOpenStreetMap();

  refreshWeatherBtn.addEventListener("click", () => refreshSeoulWeather());

  setTimeout(() => {
    if (seoulLeafletMap) seoulLeafletMap.invalidateSize();
  }, 250);

  refreshSeoulWeather();
  weatherRefreshTimer = setInterval(refreshSeoulWeather, WEATHER_REFRESH_INTERVAL);
}

function initOpenStreetMap() {
  if (!window.L) {
    seoulMap.innerHTML = "<p class='empty'>OpenStreetMap 라이브러리를 불러오지 못했습니다. 인터넷 연결 또는 CDN 접속을 확인해 주세요.</p>";
    return;
  }

  seoulLeafletMap = L.map("seoulMap", {
    center: [37.5665, 126.9780],
    zoom: 11,
    minZoom: 10,
    maxZoom: 16,
    scrollWheelZoom: true
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(seoulLeafletMap);

  const bounds = L.latLngBounds(seoulAreas.map(area => [area.lat, area.lon]));
  seoulLeafletMap.fitBounds(bounds.pad(0.18));

  seoulAreas.forEach(area => {
    const marker = L.marker([area.lat, area.lon], {
      icon: createWeatherIcon(area),
      title: area.name
    }).addTo(seoulLeafletMap);

    marker.on("click", () => {
      selectedWeatherArea = area.name;
      renderWeather();
      const data = weatherDataByArea.get(area.name);
      marker.bindPopup(buildWeatherPopup(data || area)).openPopup();
    });

    weatherMarkers.set(area.name, marker);
  });
}

function createWeatherIcon(area, data = null) {
  const levelKey = data?.airLevel?.key || "normal";
  const isActive = area.name === selectedWeatherArea;
  const html = `
    <div class="area-marker level-${levelKey} ${isActive ? "active" : ""}" data-area="${area.name}">
      <strong>${area.name}</strong>
      <span class="temp">${data ? `${formatNumber(data.temperature)}℃` : "--℃"}</span>
      <span>${data ? data.weatherLabel : "대기 중"}</span>
      <span>PM10 ${data ? formatNumber(data.pm10) : "--"}</span>
    </div>
  `;

  return L.divIcon({
    className: "weather-leaflet-marker",
    html,
    iconSize: [116, 82],
    iconAnchor: [58, 41],
    popupAnchor: [0, -42]
  });
}

async function refreshSeoulWeather() {
  if (!weatherUpdatedText) return;

  weatherUpdatedText.textContent = "불러오는 중...";

  const results = await Promise.allSettled(seoulAreas.map(fetchAreaWeather));
  const success = results
    .filter(result => result.status === "fulfilled")
    .map(result => result.value);

  if (success.length) {
    weatherDataByArea = new Map(success.map(item => [item.name, item]));
    weatherUpdatedText.textContent = `최근 갱신: ${new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} · ${success.length}/25개 구`;
    renderWeather();
    return;
  }

  weatherUpdatedText.textContent = "날씨 정보를 불러오지 못했습니다.";
  renderWeatherError();
}

async function fetchAreaWeather(area) {
  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.search = new URLSearchParams({
    latitude: area.lat,
    longitude: area.lon,
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
    timezone: "Asia/Seoul",
    forecast_days: "1"
  });

  const airUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  airUrl.search = new URLSearchParams({
    latitude: area.lat,
    longitude: area.lon,
    current: "pm10,pm2_5,us_aqi",
    timezone: "Asia/Seoul",
    forecast_days: "1"
  });

  const [forecastResponse, airResponse] = await Promise.all([
    fetch(forecastUrl),
    fetch(airUrl)
  ]);

  if (!forecastResponse.ok || !airResponse.ok) {
    throw new Error(`${area.name} API 요청 실패`);
  }

  const forecast = await forecastResponse.json();
  const air = await airResponse.json();

  return {
    ...area,
    temperature: roundValue(forecast.current?.temperature_2m),
    humidity: forecast.current?.relative_humidity_2m,
    weatherCode: forecast.current?.weather_code,
    weatherLabel: weatherCodeToText(forecast.current?.weather_code),
    windSpeed: roundValue(forecast.current?.wind_speed_10m),
    pm10: roundValue(air.current?.pm10),
    pm25: roundValue(air.current?.pm2_5),
    aqi: roundValue(air.current?.us_aqi),
    airLevel: getAirLevel(air.current?.pm10, air.current?.pm2_5)
  };
}

function renderWeather() {
  renderWeatherMarkers();
  renderSelectedWeatherCard();
  renderWeatherTable();

  if (seoulLeafletMap) {
    setTimeout(() => seoulLeafletMap.invalidateSize(), 50);
  }
}

function renderWeatherMarkers() {
  if (!window.L || !seoulLeafletMap) return;

  seoulAreas.forEach(area => {
    const marker = weatherMarkers.get(area.name);
    const data = weatherDataByArea.get(area.name);

    if (!marker) return;

    marker.setIcon(createWeatherIcon(area, data));
    marker.bindPopup(buildWeatherPopup(data || area));

    if (area.name === selectedWeatherArea && marker.isPopupOpen()) {
      marker.setPopupContent(buildWeatherPopup(data || area));
    }
  });
}

function buildWeatherPopup(data) {
  if (!data.temperature && data.temperature !== 0) {
    return `
      <div class="weather-popup">
        <strong>${data.name}</strong>
        <span>정보를 불러오는 중입니다.</span>
      </div>
    `;
  }

  return `
    <div class="weather-popup">
      <strong>${data.name}</strong>
      <span>날씨: ${data.weatherLabel}</span>
      <span>기온: ${formatNumber(data.temperature)}℃</span>
      <span>PM10: ${formatNumber(data.pm10)}㎍/㎥ · ${data.airLevel.label}</span>
      <span>PM2.5: ${formatNumber(data.pm25)}㎍/㎥</span>
      <span>AQI: ${formatNumber(data.aqi)}</span>
    </div>
  `;
}

function renderSelectedWeatherCard() {
  const data = weatherDataByArea.get(selectedWeatherArea);
  selectedAreaTitle.textContent = selectedWeatherArea || "동네를 선택하세요";

  if (!data) {
    selectedWeatherCard.innerHTML = "<p>선택한 동네의 정보를 불러오는 중입니다. API 응답이 없으면 네트워크 또는 Open-Meteo 접속 상태를 확인해 주세요.</p>";
    return;
  }

  selectedWeatherCard.innerHTML = `
    <div class="weather-metric-grid">
      <div class="weather-metric">
        <b>${formatNumber(data.temperature)}℃</b>
        <span>현재 기온</span>
      </div>
      <div class="weather-metric">
        <b>${data.weatherLabel}</b>
        <span>현재 날씨</span>
      </div>
      <div class="weather-metric">
        <b class="weather-status-${data.airLevel.key}">${formatNumber(data.pm10)}㎍/㎥</b>
        <span>미세먼지 PM10 · ${data.airLevel.label}</span>
      </div>
      <div class="weather-metric">
        <b class="weather-status-${data.airLevel.key}">${formatNumber(data.pm25)}㎍/㎥</b>
        <span>초미세먼지 PM2.5</span>
      </div>
      <div class="weather-metric">
        <b>${formatNumber(data.aqi)}</b>
        <span>미국식 AQI</span>
      </div>
      <div class="weather-metric">
        <b>${formatNumber(data.windSpeed)}km/h</b>
        <span>풍속 · 습도 ${formatNumber(data.humidity)}%</span>
      </div>
    </div>
  `;
}

function renderWeatherTable() {
  const rows = seoulAreas
    .map(area => weatherDataByArea.get(area.name))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, "ko-KR"));

  if (!rows.length) {
    weatherTableBody.innerHTML = `<tr><td colspan="6">날씨 정보를 불러오는 중입니다.</td></tr>`;
    return;
  }

  weatherTableBody.innerHTML = rows.map(data => `
    <tr>
      <td>${data.name}</td>
      <td>${data.weatherLabel}</td>
      <td>${formatNumber(data.temperature)}℃</td>
      <td class="weather-status-${data.airLevel.key}">${formatNumber(data.pm10)}㎍/㎥ · ${data.airLevel.label}</td>
      <td>${formatNumber(data.pm25)}㎍/㎥</td>
      <td>${formatNumber(data.aqi)}</td>
    </tr>
  `).join("");
}

function renderWeatherError() {
  weatherTableBody.innerHTML = `<tr><td colspan="6">API 요청에 실패했습니다. 인터넷 연결, Open-Meteo 접속 가능 여부, 브라우저 콘솔 오류를 확인해 주세요.</td></tr>`;
  selectedWeatherCard.innerHTML = "<p>날씨 정보를 불러오지 못했습니다.</p>";
}

function getAirLevel(pm10, pm25) {
  const p10 = Number(pm10);
  const p25 = Number(pm25);

  if (p10 > 150 || p25 > 75) return { key: "verybad", label: "매우 나쁨" };
  if (p10 > 80 || p25 > 35) return { key: "bad", label: "나쁨" };
  if (p10 > 30 || p25 > 15) return { key: "normal", label: "보통" };
  return { key: "good", label: "좋음" };
}

function weatherCodeToText(code) {
  const map = {
    0: "맑음",
    1: "대체로 맑음",
    2: "부분 흐림",
    3: "흐림",
    45: "안개",
    48: "상고대 안개",
    51: "약한 이슬비",
    53: "이슬비",
    55: "강한 이슬비",
    56: "어는 이슬비",
    57: "강한 어는 이슬비",
    61: "약한 비",
    63: "비",
    65: "강한 비",
    66: "어는 비",
    67: "강한 어는 비",
    71: "약한 눈",
    73: "눈",
    75: "강한 눈",
    77: "싸락눈",
    80: "약한 소나기",
    81: "소나기",
    82: "강한 소나기",
    85: "약한 눈 소나기",
    86: "강한 눈 소나기",
    95: "뇌우",
    96: "우박 동반 뇌우",
    99: "강한 우박 동반 뇌우"
  };

  return map[code] || "정보 없음";
}

function roundValue(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Math.round(Number(value) * 10) / 10;
}

function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "--";
  return value;
}
