"use strict";

const locationBtn = document.getElementById("locationBtn");
const cityForm = document.getElementById("cityForm");
const cityInput = document.getElementById("cityInput");
const moodSelect = document.getElementById("moodSelect");
const statusBox = document.getElementById("status");
const weatherCard = document.getElementById("weatherCard");
const quoteCard = document.getElementById("quoteCard");
const savedCard = document.getElementById("savedCard");

const STORAGE_KEYS = {
  mood: "quotecast-mood",
  city: "quotecast-city",
  favorite: "quotecast-favorite"
};

loadSavedPreferences();
renderSavedQuote();

locationBtn.addEventListener("click", handleUseLocation);
cityForm.addEventListener("submit", handleCitySubmit);
moodSelect.addEventListener("change", () => {
  localStorage.setItem(STORAGE_KEYS.mood, moodSelect.value);
});

async function handleUseLocation() {
  if (!navigator.geolocation) {
    showStatus(
      "Your browser does not support geolocation. Please enter a city manually.",
      "error"
    );
    return;
  }

  showStatus("Requesting your location...", "");

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;

      try {
        const weatherData = await fetchWeather(latitude, longitude);
        renderWeather(weatherData);

        const cityName =
          weatherData?.location?.city || weatherData?.location?.region || "your city";

        const topic = chooseQuoteTopic(weatherData, moodSelect.value);
        const quote = await fetchQuoteByTopic(topic);

        renderQuote(quote, topic, cityName);
        showStatus("Weather and quote loaded successfully.", "success");
      } catch (error) {
        console.error(error);
        showStatus(
          "We found your location, but some data could not be loaded. Please try again.",
          "error"
        );
      }
    },
    (error) => {
      let message = "Location failed. Please enter a city manually.";

      if (error.code === 1) {
        message = "Location access was denied. Please enter a city manually instead.";
      } else if (error.code === 2) {
        message = "Your location is unavailable. Please enter a city manually instead.";
      } else if (error.code === 3) {
        message = "Location request timed out. Please enter a city manually instead.";
      }

      showStatus(message, "error");
    },
    {
      enableHighAccuracy: true,
      timeout: 10000
    }
  );
}

async function handleCitySubmit(event) {
  event.preventDefault();

  const city = cityInput.value.trim();
  if (!city) return;

  localStorage.setItem(STORAGE_KEYS.city, city);
  showStatus(`Looking up ${city}...`, "");

  try {
    const coords = await fetchGeocode(city);

    if (!coords) {
      throw new Error("Could not geocode city.");
    }

    const weatherData = await fetchWeather(coords.lat, coords.lng);
    renderWeather(weatherData);

    const topic = chooseQuoteTopic(weatherData, moodSelect.value);
    const quote = await fetchQuoteByTopic(topic);

    renderQuote(quote, topic, city);
    showStatus(`Showing your quote for ${city}.`, "success");
  } catch (error) {
    console.error(error);
    weatherCard.textContent = "Weather could not be loaded.";
    quoteCard.textContent = "A quote could not be loaded.";
    showStatus(
      "We could not load that city. Check the spelling and try again.",
      "error"
    );
  }
}

async function fetchGeocode(city) {
  const response = await fetch(
    `https://cse2004.com/api/geocode?address=${encodeURIComponent(city)}`
  );

  if (!response.ok) {
    throw new Error("Geocode request failed.");
  }

  const data = await response.json();
  const firstResult = data.results && data.results[0];

  if (!firstResult) return null;

  return firstResult.geometry.location;
}

async function fetchWeather(latitude, longitude) {
  const response = await fetch(
    `https://cse2004.com/api/weather?latitude=${latitude}&longitude=${longitude}`
  );

  if (!response.ok) {
    throw new Error("Weather request failed.");
  }

  return response.json();
}

async function fetchQuoteByTopic(topic) {
  const response = await fetch(
    `https://cse2004.com/api/quotes?topic=${encodeURIComponent(topic)}&limit=10`
  );

  if (!response.ok) {
    throw new Error("Quotes request failed.");
  }

  const data = await response.json();

  if (Array.isArray(data) && data.length > 0) {
    const randomIndex = Math.floor(Math.random() * data.length);
    return data[randomIndex];
  }

  const fallbackResponse = await fetch("https://cse2004.com/api/quotes/random");

  if (!fallbackResponse.ok) {
    throw new Error("Fallback quote request failed.");
  }

  return fallbackResponse.json();
}

function chooseQuoteTopic(weatherData, mood) {
  const description =
    weatherData?.weatherCondition?.description?.text?.toLowerCase() || "";
  const temp = weatherData?.temperature?.degrees ?? 70;

  if (mood === "overwhelmed") return "simplicity";
  if (mood === "curious") return "humor";
  if (mood === "inspired") return "design";
  if (mood === "calm") return "simplicity";

  if (description.includes("rain")) return "simplicity";
  if (description.includes("cloud")) return "design";
  if (temp <= 45) return "simplicity";
  if (temp >= 80) return "humor";

  return "design";
}

function renderWeather(data) {
  const city =
    data?.location?.city ||
    data?.location?.region ||
    "Current location";

  const temperature = data?.temperature?.degrees ?? "--";
  const description =
    data?.weatherCondition?.description?.text || "Unavailable";
  const humidity =
    data?.relativeHumidity ?? "Unavailable";
  const feelsLike =
    data?.feelsLikeTemperature?.degrees ?? "Unavailable";

  weatherCard.innerHTML = `
    <div class="weather-main">
      <div>
        <h3>${escapeHtml(city)}</h3>
        <p class="weather-temp">${temperature}°F</p>
        <p>${escapeHtml(description)}</p>
      </div>
      <div>
        <p><strong>Feels like:</strong> ${feelsLike}°F</p>
        <p><strong>Humidity:</strong> ${humidity}%</p>
      </div>
    </div>
  `;
}

function renderQuote(quote, topic, cityName) {
  const text = quote.text || "No quote found.";
  const author = quote.author || "Unknown";
  const tags = Array.isArray(quote.topics) ? quote.topics : [topic];

  quoteCard.innerHTML = `
    <p class="quote-text">“${escapeHtml(text)}”</p>
    <p class="quote-meta">— ${escapeHtml(author)}</p>
    <div class="quote-topic-row">
      ${tags.map(tag => `<span class="quote-tag">${escapeHtml(tag)}</span>`).join("")}
    </div>
    <p class="quote-meta">
      Chosen for ${escapeHtml(cityName)} with a <strong>${escapeHtml(moodSelect.value)}</strong> mood.
    </p>
    <button id="saveQuoteBtn" class="secondary-btn" type="button">Save this quote</button>
  `;

  const saveBtn = document.getElementById("saveQuoteBtn");
  saveBtn.addEventListener("click", () => {
    localStorage.setItem(
      STORAGE_KEYS.favorite,
      JSON.stringify({
        text,
        author,
        topic,
        mood: moodSelect.value
      })
    );

    renderSavedQuote();
    showStatus("Quote saved to favorites.", "success");
  });
}

function renderSavedQuote() {
  const raw = localStorage.getItem(STORAGE_KEYS.favorite);

  if (!raw) {
    savedCard.textContent = "No favorite saved yet.";
    savedCard.classList.add("empty-state");
    return;
  }

  const favorite = JSON.parse(raw);

  savedCard.classList.remove("empty-state");
  savedCard.innerHTML = `
    <p class="quote-text">“${escapeHtml(favorite.text)}”</p>
    <p class="quote-meta">— ${escapeHtml(favorite.author)}</p>
    <div class="quote-topic-row">
      <span class="quote-tag">${escapeHtml(favorite.topic)}</span>
      <span class="quote-tag">${escapeHtml(favorite.mood)}</span>
    </div>
  `;
}

function loadSavedPreferences() {
  const savedMood = localStorage.getItem(STORAGE_KEYS.mood);
  const savedCity = localStorage.getItem(STORAGE_KEYS.city);

  if (savedMood) {
    moodSelect.value = savedMood;
  }

  if (savedCity) {
    cityInput.value = savedCity;
  }
}

function showStatus(message, type) {
  statusBox.textContent = message;
  statusBox.className = "status";

  if (type) {
    statusBox.classList.add(type);
  }
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}