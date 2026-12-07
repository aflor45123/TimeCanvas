/* TimeCanvas — Interactive Art History Map */

// Initialize Leaflet map.
const worldBounds = [
  [-90, -180],
  [90, 180]
];

const map = L.map("map", {
  crs: L.CRS.EPSG4326,
  zoomSnap: 0,
  maxZoom: 17
}).fitBounds(worldBounds);

map.zoomControl.setPosition("topright");
map.setMinZoom(map.getZoom());
// Reset map to the original world view
const ResetMapControl = L.Control.extend({
  options: {
    position: "topright"
  },

  onAdd: function () {
    const container = L.DomUtil.create(
      "div",
      "leaflet-bar reset-map-control"
    );

    const button = L.DomUtil.create(
      "button",
      "reset-map-button",
      container
    );

    button.type = "button";
    button.innerHTML = "&#8962;";
    button.title = "Reset Map View";
    button.setAttribute("aria-label", "Reset Map View");

    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);

    L.DomEvent.on(button, "click", function (event) {
      L.DomEvent.stop(event);

      map.closePopup();
      map.fitBounds(worldBounds, {
        animate: true
      });
    });

    return container;
  }
});

map.addControl(new ResetMapControl());

// Load country boundaries.
fetch("./world-countries.geojson")
  .then(response => {
    if (!response.ok) {
      throw new Error("Could not load world map");
    }

    return response.json();
  })
  .then(countries => {
    L.geoJSON(countries, {
      style: {
        color: "#a6a6a6",
        weight: 1,
        fillColor: "#ffffff",
        fillOpacity: 1
      },

      onEachFeature(feature, layer) {
        const name =
          feature.properties?.ADMIN ||
          feature.properties?.name ||
          "Unknown country";

        layer.bindTooltip(name, {
          sticky: true
        });
      }
    }).addTo(map);
  })
  .catch(error => {
    console.error("Map loading error:", error);
  });


// ==========================================
// Artwork marker clustering
// ==========================================

const timelineArtworkLayer = L.markerClusterGroup({
  showCoverageOnHover: false,
  spiderfyOnMaxZoom: false,
  zoomToBoundsOnClick: false
}).addTo(map);

const artworkMarkers = new Map();


// ==========================================
// Application state
// ==========================================

let artworks = [];
let selectedStartYear = 1000;
let selectedEndYear = 2026;
let searchArtworkIds = null;


// ==========================================
// Artwork detail elements
// ==========================================

const artworkDetailPanel =
  document.getElementById("artwork-detail-panel");

const artworkDetailContent =
  document.getElementById("artwork-detail-content");

const closeArtworkDetails =
  document.getElementById("close-artwork-details");

let selectedDetailArtwork = null;


// ==========================================
// Previous and next artwork navigation
// ==========================================

const detailNavigation = document.createElement("nav");

detailNavigation.className = "detail-navigation";

detailNavigation.setAttribute(
  "aria-label",
  "Browse artworks"
);

const previousArtwork = document.createElement("button");

previousArtwork.type = "button";
previousArtwork.textContent = "\u2190";

previousArtwork.setAttribute(
  "aria-label",
  "Previous artwork"
);

const nextArtwork = document.createElement("button");

nextArtwork.type = "button";
nextArtwork.textContent = "\u2192";

nextArtwork.setAttribute(
  "aria-label",
  "Next artwork"
);

const detailPosition = document.createElement("span");

detailPosition.setAttribute("aria-live", "polite");

detailNavigation.append(
  previousArtwork,
  detailPosition,
  nextArtwork
);

artworkDetailPanel.insertBefore(
  detailNavigation,
  artworkDetailContent
);


// Get artworks matching the current filters.
function detailArtworks() {
  return artworks.filter(artwork =>
    artworkMatchesTimeline(artwork) &&
    (
      searchArtworkIds === null ||
      searchArtworkIds.has(String(artwork.id))
    )
  );
}


// Update previous/next navigation.
function updateDetailNavigation() {
  const collection = detailArtworks();

  const index = collection.findIndex(
    artwork => artwork.id === selectedDetailArtwork?.id
  );

  previousArtwork.disabled = index <= 0;

  nextArtwork.disabled =
    index < 0 ||
    index >= collection.length - 1;

  detailPosition.textContent =
    index < 0
      ? "Outside current filters"
      : `${index + 1} of ${collection.length}`;
}


// Navigate to another artwork.
function navigateArtwork(offset) {
  const collection = detailArtworks();

  const index = collection.findIndex(
    artwork => artwork.id === selectedDetailArtwork?.id
  );

  if (
    index < 0 ||
    !collection[index + offset]
  ) {
    return;
  }

  showArtworkDetails(collection[index + offset]);

  artworkDetailContent.scrollTop = 0;
}


previousArtwork.addEventListener("click", () => {
  navigateArtwork(-1);
});

nextArtwork.addEventListener("click", () => {
  navigateArtwork(1);
});


// Close artwork details.
closeArtworkDetails.addEventListener("click", () => {
  artworkDetailPanel.hidden = true;
});


// Allow users to close artwork details with Escape.
document.addEventListener("keydown", event => {
  if (
    event.key === "Escape" &&
    !artworkDetailPanel.hidden
  ) {
    artworkDetailPanel.hidden = true;
  }
});


// ==========================================
// Consistent artwork information
// ==========================================

// Provide consistent feedback for missing metadata.
function detailText(value) {
  if (
    value == null ||
    String(value).trim() === ""
  ) {
    return "Information currently unavailable";
  }

  return String(value).trim();
}


// Convert HTML descriptions into readable plain text.
function cleanDescription(value) {
  if (!value) {
    return "";
  }

  const doc = new DOMParser().parseFromString(
    String(value),
    "text/html"
  );

  doc.querySelectorAll("script, style").forEach(node => {
    node.remove();
  });

  doc.querySelectorAll("p, div, li").forEach(node => {
    node.append("\n\n");
  });

  doc.querySelectorAll("br").forEach(node => {
    node.replaceWith("\n");
  });

  return doc.body.textContent.trim();
}


// Display standardized artwork information.
function showArtworkDetails(artwork) {
  selectedDetailArtwork = artwork;

  // Preserve previous/next artwork navigation.
  updateDetailNavigation();

  artworkDetailContent.replaceChildren();
  artworkDetailContent.scrollTop = 0;

  // Artwork title.
  const title = document.createElement("h2");

  title.textContent =
    artwork.title || "Untitled artwork";

  artworkDetailContent.appendChild(title);


  // Artwork image.
  const imageFallback = document.createElement("p");

  imageFallback.className = "detail-image-fallback";

  imageFallback.textContent =
    "Artwork image unavailable.";

  if (artwork.image_url) {
    const image = document.createElement("img");

    image.alt =
      artwork.title || "Artwork image";

    image.loading = "lazy";

    image.addEventListener("error", () => {
      image.replaceWith(imageFallback);
    }, { once: true });

    image.src = artwork.image_url;

    artworkDetailContent.appendChild(image);
  } else {
    artworkDetailContent.appendChild(imageFallback);
  }


  // Format artwork dates.
  const dates = [
    artwork.date_start,
    artwork.date_end
  ].filter(value =>
    value != null && value !== ""
  );

  const year =
    artwork.date_display ||
    [...new Set(dates)].join("–");


  // Standardized artwork metadata.
  const fields = [
    ["Artist", artwork.artist],
    ["Date", year],
    ["Art movement", artwork.movement || artwork.style],
    ["Place of origin", artwork.place_of_origin],
    ["Medium", artwork.medium],
    ["Source", artwork.source]
  ];

  const metadata = document.createElement("dl");

  metadata.className = "detail-metadata";

  fields.forEach(([label, value]) => {
    const row = document.createElement("div");

    const term = document.createElement("dt");

    term.textContent = label;

    const definition = document.createElement("dd");

    definition.textContent = detailText(value);

    row.append(term, definition);

    metadata.appendChild(row);
  });

  artworkDetailContent.appendChild(metadata);


  // Artwork description and historical context.
  const heading = document.createElement("h3");

  heading.textContent =
    "Description and historical context";

  const description = document.createElement("p");

  description.className = "detail-description";

  description.textContent =
    cleanDescription(artwork.description) ||
    cleanDescription(artwork.short_description) ||
    "Historical information is currently unavailable for this artwork.";

  artworkDetailContent.append(
    heading,
    description
  );


  // Link to the original museum collection.
  if (
    artwork.source === "Art Institute of Chicago" &&
    /^\d+$/.test(String(artwork.id))
  ) {
    const link = document.createElement("a");

    link.href =
      `https://www.artic.edu/artworks/${artwork.id}`;

    link.textContent =
      "View original museum record";

    link.className = "detail-source-link";

    link.target = "_blank";

    link.rel = "noopener noreferrer";

    artworkDetailContent.appendChild(link);
  }


  // Display the artwork information panel.
  artworkDetailPanel.hidden = false;

  artworkDetailContent.scrollTop = 0;
}


// ==========================================
// Improved marker cluster navigation
// ==========================================

// Display grouped artworks when a cluster is clicked.
timelineArtworkLayer.on("clusterclick", event => {
  const cluster = event.layer;

  const markers = cluster.getAllChildMarkers();

  const content = document.createElement("section");

  content.className = "cluster-artworks";


  // Cluster heading.
  const heading = document.createElement("h3");

  heading.textContent =
    `${markers.length} artworks in this area`;


  // Instructions for users.
  const hint = document.createElement("p");

  hint.textContent =
    "Select an artwork below or zoom in to explore.";


  // Zoom and separate markers button.
  const zoomButton = document.createElement("button");

  zoomButton.type = "button";

  zoomButton.className = "cluster-zoom-button";

  zoomButton.textContent =
    "Zoom / separate markers";


  zoomButton.addEventListener("click", () => {
    map.closePopup();

    const positions = new Set(
      markers.map(marker => {
        const position = marker.getLatLng();

        return `${position.lat},${position.lng}`;
      })
    );

    // Separate markers sharing identical coordinates.
    if (
      positions.size === 1 ||
      map.getZoom() >= map.getMaxZoom()
    ) {
      cluster.spiderfy();
    } else {
      cluster.zoomToBounds();
    }
  });


  // Sort grouped artworks alphabetically.
  markers.sort((a, b) =>
    String(a.artwork?.title || "").localeCompare(
      String(b.artwork?.title || "")
    )
  );


  // Create a scrollable artwork list.
  const list = document.createElement("div");

  list.className = "cluster-artwork-list";

  markers.forEach(marker => {
    const artwork = marker.artwork;

    if (!artwork) {
      return;
    }

    const button = document.createElement("button");

    button.type = "button";

    button.className = "cluster-artwork-button";

    const title = document.createElement("strong");

    title.textContent =
      artwork.title || "Untitled artwork";

    const artist = document.createElement("span");

    artist.textContent =
      artwork.artist || "Unknown artist";

    button.append(title, artist);


    // Open artwork information directly.
    button.addEventListener("click", () => {
      map.closePopup();

      showArtworkDetails(artwork);
    });

    list.appendChild(button);
  });


  content.append(
    heading,
    hint,
    zoomButton,
    list
  );


  // Display the cluster popup.
  L.popup({
    maxWidth: 340
  })
    .setLatLng(cluster.getLatLng())
    .setContent(content)
    .openOn(map);
});


// ==========================================
// Individual artwork marker popup
// ==========================================

function createArtworkPopup(artwork) {
  const container = document.createElement("article");

  container.className = "art-popup";


  // Artwork preview image.
  if (artwork.image_url) {
    const image = document.createElement("img");

    image.src = artwork.image_url;

    image.alt =
      artwork.title || "Artwork image";

    image.loading = "lazy";

    image.addEventListener("error", () => {
      image.remove();
    }, { once: true });

    container.appendChild(image);
  }


  // Artwork preview information.
  const information = document.createElement("div");

  const title = document.createElement("h2");

  title.textContent =
    artwork.title || "Untitled artwork";


  const artist = document.createElement("p");

  artist.textContent =
    `Artist: ${artwork.artist || "Unknown"}`;


  const year = document.createElement("p");

  year.textContent =
    `Year: ${
      artwork.date_display ||
      artwork.date_start ||
      "Unknown"
    }`;


  const movement = document.createElement("p");

  movement.textContent =
    `Movement: ${
      artwork.movement ||
      artwork.style ||
      "Information unavailable"
    }`;


  // More Information button.
  const moreButton = document.createElement("button");

  moreButton.type = "button";

  moreButton.className = "art-popup-more";

  moreButton.textContent = "More Information";

  moreButton.addEventListener("click", () => {
    showArtworkDetails(artwork);
  });


  information.append(
    title,
    artist,
    year,
    movement,
    moreButton
  );

  container.appendChild(information);

  return container;
}


// ==========================================
// Timeline filtering
// ==========================================

// Check whether artwork dates overlap the selected range.
function artworkMatchesTimeline(artwork) {
  if (
    artwork.date_start == null ||
    artwork.date_end == null ||
    artwork.date_start === "" ||
    artwork.date_end === ""
  ) {
    return false;
  }

  const start = Number(artwork.date_start);

  const end = Number(artwork.date_end);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start > end
  ) {
    return false;
  }

  return (
    start <= selectedEndYear &&
    end >= selectedStartYear
  );
}


// ==========================================
// Display artwork markers
// ==========================================

function displayArtworks() {
  map.closePopup();

  updateDetailNavigation();

  timelineArtworkLayer.clearLayers();

  artworkMarkers.clear();


  // Apply timeline and search filters.
  const matchingArtworks = artworks.filter(artwork => {
    const matchesTimeline =
      artworkMatchesTimeline(artwork);

    const matchesSearch =
      searchArtworkIds === null ||
      searchArtworkIds.has(String(artwork.id));

    return matchesTimeline && matchesSearch;
  });


  // Create markers for matching artworks.
  matchingArtworks.forEach(artwork => {
    const coordinates = artwork.coordinates;

    if (
      !coordinates ||
      coordinates.latitude == null ||
      coordinates.longitude == null ||
      coordinates.latitude === "" ||
      coordinates.longitude === ""
    ) {
      return;
    }

    const lat = Number(coordinates.latitude);

    const lng = Number(coordinates.longitude);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return;
    }


    const marker = L.marker([lat, lng]);


    // Store artwork data for cluster navigation.
    marker.artwork = artwork;


    marker.bindPopup(
      createArtworkPopup(artwork),
      {
        maxWidth: 350
      }
    );


    marker.bindTooltip(
      artwork.title || "Artwork"
    );


    timelineArtworkLayer.addLayer(marker);

    artworkMarkers.set(
      artwork.id,
      marker
    );
  });


  // Update timeline result count.
  document.dispatchEvent(
    new CustomEvent("timelineResultsUpdated", {
      detail: {
        count: matchingArtworks.length,
        mappedCount: artworkMarkers.size
      }
    })
  );
}


// ==========================================
// Listen for timeline changes
// ==========================================

document.addEventListener(
  "timelineChange",
  event => {
    selectedStartYear =
      event.detail.startYear;

    selectedEndYear =
      event.detail.endYear;

    displayArtworks();
  }
);


// ==========================================
// Listen for search filtering
// ==========================================

window.addEventListener(
  "timecanvas:search-changed",
  event => {
    const results = event.detail?.artworks;

    if (!Array.isArray(results)) {
      searchArtworkIds = null;
    } else {
      searchArtworkIds = new Set(
        results.map(artwork =>
          String(artwork.id)
        )
      );
    }

    displayArtworks();
  }
);


// ==========================================
// Load artwork dataset
// ==========================================

fetch("./data/artworks.json")
  .then(response => {
    if (!response.ok) {
      throw new Error(
        `Could not load artworks: ${response.status}`
      );
    }

    return response.json();
  })
  .then(data => {
    if (!Array.isArray(data)) {
      throw new Error(
        "artworks.json must contain an array"
      );
    }

    artworks = data;

    // Render the initial artwork collection.
    displayArtworks();


    // Notify timeline and other components.
    document.dispatchEvent(
      new CustomEvent("timecanvas:artworks-loaded", {
        detail: {
          artworks: artworks
        }
      })
    );


    // Notify search components.
    window.dispatchEvent(
      new CustomEvent("timecanvas:artworks-loaded", {
        detail: {
          artworks: artworks
        }
      })
    );
  })
  .catch(error => {
    console.error(
      "Artwork loading error:",
      error
    );

    const status =
      document.getElementById("timecanvasSearchStatus");

    if (status) {
      status.textContent =
        "Unable to load artworks.";
    }
  });