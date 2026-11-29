const DEFAULT_CENTER = [32.6, -84.2];
const DEFAULT_ZOOM = 5;

const map = L.map("map").setView(DEFAULT_CENTER, DEFAULT_ZOOM);

const darkAtlas = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
  {
    maxZoom: 16,
    attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ"
  }
);

const imagery = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  {
    maxZoom: 19,
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
  }
);

const openStreetMap = L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
  }
);

darkAtlas.addTo(map);

L.control.layers(
  {
    "Dark Atlas": darkAtlas,
    "Imagery": imagery,
    "OpenStreetMap": openStreetMap
  },
  null,
  {
    position: "topright",
    collapsed: true
  }
).addTo(map);
const cameraIcon = L.divIcon({
  html: `
    <div class="atlas-marker">
      <span class="marker-north">N</span>
      <span class="camera-body">
        <span class="camera-lens"></span>
      </span>
      <span class="marker-point"></span>
    </div>
  `,
  className: "camera-marker",
  iconSize: [58, 68],
  iconAnchor: [29, 64],
  popupAnchor: [0, -62]
});

let allPhotos = [];
let markers = [];

fetch("data/photos.json")
  .then(response => {
    if (!response.ok) {
      throw new Error(`Photo data failed to load (${response.status})`);
    }
    return response.json();
  })
  .then(photos => {
    allPhotos = photos;
    buildCategoryFilters(photos);
    showPhotos("All");
  })
  .catch(error => {
    console.error(error);
    document.getElementById("photo-count").textContent =
      "Photos could not be loaded. Run the site through a local web server.";
  });

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanText(value) {
  if (value == null) return "";
  const text = String(value).trim();
  if (!text || text.toLowerCase() === "undefined" || text.toLowerCase() === "null") {
    return "";
  }
  return text;
}

function displayTitle(photo) {
  return cleanText(photo.title) || "Untitled photo";
}

function displayLocation(photo) {
  const location = cleanText(photo.location);
  const placeholder = !location || location.toLowerCase() === "gps location" || location.toLowerCase() === "location needed";
  if (!placeholder) return location;
  if (Number.isFinite(photo.lat) && Number.isFinite(photo.lng)) return "Coordinates recorded";
  return "Location unavailable";
}

function displayCaption(photo) {
  const caption = cleanText(photo.caption);
  if (!caption || caption.toLowerCase() === "caption coming soon." || caption.toLowerCase() === "caption coming soon") {
    return "No description available.";
  }
  return caption;
}

function displayCategory(photo) {
  return cleanText(photo.category) || "Uncategorized";
}

function formatPhotoDate(value) {
  const raw = cleanText(value);
  if (!raw || raw.toLowerCase() === "date unknown" || raw.toLowerCase() === "coming soon") {
    return "Date unknown";
  }

  const match = raw.match(/^(\d{4}):(\d{2}):(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return raw;

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const month = months[Number(match[2]) - 1];
  if (!month) return raw;

  const day = Number(match[3]);
  let formatted = `${month} ${day}, ${match[1]}`;
  if (match[4] != null) {
    let hour = Number(match[4]);
    const minute = match[5];
    const suffix = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    formatted += `, ${hour}:${minute} ${suffix}`;
  }
  return formatted;
}

function popupHtml(photo) {
  const title = displayTitle(photo);
  const image = cleanText(photo.image);
  const imageHtml = image
    ? `<img class="popup-photo" src="${escapeHtml(image)}" alt="${escapeHtml(title)}" />`
    : "";

  return `
    <div class="popup-card">
      ${imageHtml}
      <h3>${escapeHtml(title)}</h3>
      <p><strong>📍</strong> ${escapeHtml(displayLocation(photo))}</p>
      <p>${escapeHtml(displayCaption(photo))}</p>
      <span class="category-tag">${escapeHtml(displayCategory(photo))}</span>
    </div>
  `;
}

function fitMapToMarkers() {
  if (markers.length === 1) {
    map.setView(markers[0].getLatLng(), 12);
  } else if (markers.length > 1) {
    map.fitBounds(L.featureGroup(markers).getBounds(), { padding: [40, 40] });
  } else {
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  }
}

function showPhotos(category) {
  markers.forEach(marker => map.removeLayer(marker));
  markers = [];

  const selectedPhotos = category === "All"
    ? allPhotos
    : allPhotos.filter(photo => photo.category === category);

  const filteredPhotos = selectedPhotos.filter(photo =>
    Number.isFinite(photo.lat) && Number.isFinite(photo.lng)
  );
  const awaitingLocation = selectedPhotos.length - filteredPhotos.length;

  document.getElementById("photo-count").textContent =
    `Showing ${filteredPhotos.length} mapped photo${filteredPhotos.length === 1 ? "" : "s"}` +
    (awaitingLocation ? ` • ${awaitingLocation} need${awaitingLocation === 1 ? "s" : ""} location` : "");

  filteredPhotos.forEach(photo => {
    const marker = L.marker([photo.lat, photo.lng], { icon: cameraIcon })
      .addTo(map)
      .bindPopup(popupHtml(photo));

    marker.on("click", () => openPhotoPanel(photo));
    markers.push(marker);
  });

  fitMapToMarkers();
}

function buildCategoryFilters(photos) {
  const filters = document.querySelector(".filters");
  const categories = [...new Set(photos.map(photo => photo.category))].sort();

  categories.forEach(category => {
    const button = document.createElement("button");
    button.dataset.category = category;
    button.textContent = category;
    filters.appendChild(button);
  });

  bindFilterButtons();
}

function bindFilterButtons() {
  document.querySelectorAll(".filters button").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filters button").forEach(item => {
        item.classList.remove("active");
      });

      button.classList.add("active");
      showPhotos(button.dataset.category);
    });
  });
}

document.querySelector('.filters button[data-category="All"]').classList.add("active");

function openPhotoPanel(photo) {
  const title = displayTitle(photo);
  document.getElementById("photo-panel").classList.remove("hidden");
  document.getElementById("panel-image").src = cleanText(photo.image);
  document.getElementById("panel-image").alt = title;
  document.getElementById("panel-title").textContent = title;
  document.getElementById("panel-location").textContent = `📍 ${displayLocation(photo)}`;
  document.getElementById("panel-date").textContent = `📅 ${formatPhotoDate(photo.date)}`;
  document.getElementById("panel-caption").textContent = displayCaption(photo);
  document.getElementById("panel-category").textContent = displayCategory(photo);
  document.getElementById("camera-info").innerHTML = `
    <p><strong>Camera:</strong> ${escapeHtml(cleanText(photo.camera) || "Unknown")}</p>
    <p><strong>Lens:</strong> ${escapeHtml(cleanText(photo.lens) || "Unknown")}</p>
  `;
}

document.getElementById("close-panel").addEventListener("click", () => {
  document.getElementById("photo-panel").classList.add("hidden");
});

document.getElementById("enter-atlas").addEventListener("click", () => {
  document.getElementById("landing-page").classList.add("hidden");
  setTimeout(() => {
    map.invalidateSize();
    fitMapToMarkers();
  }, 350);
});
