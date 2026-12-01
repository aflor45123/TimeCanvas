/* TimeCanvas — Search, Filtering and Sorting */

const tcSearchInput = document.getElementById("timecanvasSearchInput");
const tcStyleFilter = document.getElementById("timecanvasStyleFilter");
const tcPeriodFilter = document.getElementById("timecanvasPeriodFilter");
const tcSearchResults = document.getElementById("timecanvasSearchResults");
const tcSearchStatus = document.getElementById("timecanvasSearchStatus");
const tcClearSearch = document.getElementById("timecanvasClearSearch");
const tcSearchPanel = document.querySelector(".timecanvas-search-panel");
const tcSearchToggle = document.getElementById("timecanvasSearchToggle");
const tcSearchContent = document.getElementById("timecanvasSearchContent");

let tcArtworks = [];
let tcStartYear = 1000;
let tcEndYear = 2026;

const tcSearchIndex = new Map();

/* =========================================
   Search instructions
   ========================================= */

const tcSearchLabel = tcSearchPanel.querySelector(
    ".timecanvas-search-label"
);

if (tcSearchLabel) {
    tcSearchLabel.textContent =
        "Search by artwork, artist, movement, location, year, or description";
}

tcSearchInput.placeholder = "Try Picasso, Spain, or 1889";

const tcSearchHelp = document.createElement("p");

tcSearchHelp.className = "timecanvas-search-help";

tcSearchHelp.textContent =
    "Use keywords such as landscape, portrait, or oil painting to discover artworks.";

tcSearchInput.after(tcSearchHelp);


/* =========================================
   Sorting controls
   ========================================= */

const tcSortGroup = document.createElement("div");

tcSortGroup.className = "timecanvas-filter-group";

const tcSortLabel = document.createElement("label");

tcSortLabel.className = "timecanvas-search-label";
tcSortLabel.htmlFor = "timecanvasSortFilter";
tcSortLabel.textContent = "Sort results by";

const tcSortFilter = document.createElement("select");

tcSortFilter.id = "timecanvasSortFilter";
tcSortFilter.className = "timecanvas-search-filter";

[
    ["az", "Artwork title (A–Z)"],
    ["za", "Artwork title (Z–A)"],
    ["oldest", "Oldest first"],
    ["newest", "Newest first"],
    ["artist", "Artist name (A–Z)"]
].forEach(([value, label]) => {
    tcSortFilter.add(new Option(label, value));
});

tcSortGroup.append(tcSortLabel, tcSortFilter);

const tcFilterContainer = tcSearchPanel.querySelector(
    ".timecanvas-search-filters"
);

tcFilterContainer.after(tcSortGroup);


/* =========================================
   Active filter indicators
   ========================================= */

const tcActiveFilters = document.createElement("div");

tcActiveFilters.id = "timecanvasActiveFilters";
tcActiveFilters.className = "timecanvas-active-filters";
tcActiveFilters.hidden = true;

tcSortGroup.after(tcActiveFilters);

tcSearchStatus.setAttribute("aria-live", "polite");


/* =========================================
   Text normalization
   ========================================= */

function tcNormalize(value) {
    return String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function tcPlainDescription(value) {
    if (!value) {
        return "";
    }

    const documentContent = new DOMParser().parseFromString(
        String(value),
        "text/html"
    );

    documentContent
        .querySelectorAll("script, style")
        .forEach(element => element.remove());

    return documentContent.body.textContent || "";
}

function tcMovement(artwork) {
    return String(
        artwork.movement || artwork.style || ""
    ).trim();
}


/* =========================================
   Artwork date ranges
   ========================================= */

function tcDateRange(artwork) {
    if (
        artwork.date_start === null ||
        artwork.date_start === undefined ||
        artwork.date_start === "" ||
        artwork.date_end === null ||
        artwork.date_end === undefined ||
        artwork.date_end === ""
    ) {
        return null;
    }

    const start = Number(artwork.date_start);
    const end = Number(artwork.date_end);

    if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start > end
    ) {
        return null;
    }

    return { start, end };
}

function tcMatchesDates(artwork, start, end) {
    const dates = tcDateRange(artwork);

    if (!dates) {
        return false;
    }

    return dates.start <= end && dates.end >= start;
}


/* =========================================
   Build searchable artwork information
   ========================================= */

function tcBuildSearchIndex() {
    tcSearchIndex.clear();

    tcArtworks.forEach(artwork => {
        const searchableText = [
            artwork.title,
            artwork.artist,
            tcMovement(artwork),
            artwork.place_of_origin,
            artwork.medium,
            artwork.date_display,
            artwork.date_start,
            artwork.date_end,
            tcPlainDescription(artwork.description),
            tcPlainDescription(artwork.short_description)
        ].join(" ");

        tcSearchIndex.set(
            String(artwork.id),
            tcNormalize(searchableText)
        );
    });
}


/* =========================================
   Populate filter dropdowns
   ========================================= */

function tcPopulateFilters() {
    const previousStyle = tcStyleFilter.value;
    const previousPeriod = tcPeriodFilter.value;

    const movements = [
        ...new Set(
            tcArtworks
                .map(tcMovement)
                .filter(Boolean)
        )
    ].sort((a, b) => a.localeCompare(b));

    tcStyleFilter.replaceChildren(
        new Option("All styles", "")
    );

    movements.forEach(movement => {
        tcStyleFilter.add(
            new Option(movement, movement)
        );
    });

    tcPeriodFilter.replaceChildren(
        new Option("All centuries", "")
    );

    for (
        let century = 1000;
        century <= 2000;
        century += 100
    ) {
        const hasArtworks = tcArtworks.some(artwork =>
            tcMatchesDates(
                artwork,
                century,
                century + 99
            )
        );

        if (hasArtworks) {
            tcPeriodFilter.add(
                new Option(
                    `${century}s`,
                    String(century)
                )
            );
        }
    }

    tcStyleFilter.value = previousStyle;

    if (tcStyleFilter.selectedIndex === -1) {
        tcStyleFilter.value = "";
    }

    tcPeriodFilter.value = previousPeriod;

    if (tcPeriodFilter.selectedIndex === -1) {
        tcPeriodFilter.value = "";
    }
}


/* =========================================
   Search and filtering
   ========================================= */

function tcFindMatches() {
    const query = tcNormalize(tcSearchInput.value);

    const keywords = query
        .split(/\s+/)
        .filter(Boolean);

    const movement = tcStyleFilter.value;
    const century = tcPeriodFilter.value;

    return tcArtworks.filter(artwork => {
        const searchableText =
            tcSearchIndex.get(String(artwork.id)) || "";

        const matchesSearch = keywords.every(keyword =>
            searchableText.includes(keyword)
        );

        const matchesMovement =
            !movement ||
            tcMovement(artwork) === movement;

        const matchesTimeline = tcMatchesDates(
            artwork,
            tcStartYear,
            tcEndYear
        );

        const matchesCentury =
            !century ||
            tcMatchesDates(
                artwork,
                Number(century),
                Number(century) + 99
            );

        return (
            matchesSearch &&
            matchesMovement &&
            matchesTimeline &&
            matchesCentury
        );
    });
}


/* =========================================
   Sort artwork results
   ========================================= */

function tcSortArtworks(collection) {
    const sorted = [...collection];

    function compareTitles(a, b) {
        return String(a.title || "").localeCompare(
            String(b.title || ""),
            undefined,
            { sensitivity: "base" }
        );
    }

    function compareDates(a, b, direction) {
        const first = tcDateRange(a);
        const second = tcDateRange(b);

        if (!first && !second) {
            return compareTitles(a, b);
        }

        if (!first) return 1;
        if (!second) return -1;

        return (
            direction * (first.start - second.start) ||
            compareTitles(a, b)
        );
    }

    switch (tcSortFilter.value) {
        case "za":
            sorted.sort((a, b) => compareTitles(b, a));
            break;

        case "oldest":
            sorted.sort((a, b) => compareDates(a, b, 1));
            break;

        case "newest":
            sorted.sort((a, b) => compareDates(a, b, -1));
            break;

        case "artist":
            sorted.sort((a, b) => {
                return String(a.artist || "").localeCompare(
                    String(b.artist || ""),
                    undefined,
                    { sensitivity: "base" }
                ) || compareTitles(a, b);
            });
            break;

        default:
            sorted.sort(compareTitles);
    }

    return sorted;
}


/* =========================================
   Clear and reset filters
   ========================================= */

function tcClearSearchFilters() {
    tcSearchInput.value = "";
    tcStyleFilter.value = "";
    tcPeriodFilter.value = "";

    tcUpdateSearch();

    tcSearchInput.focus();
}

function tcResetAllFilters() {
    tcSearchInput.value = "";
    tcStyleFilter.value = "";
    tcPeriodFilter.value = "";

    const resetTimelineButton =
        document.getElementById("reset-timeline");

    if (
        resetTimelineButton &&
        !resetTimelineButton.disabled
    ) {
        resetTimelineButton.click();
    }

    tcUpdateSearch();
    tcSearchInput.focus();
}


/* =========================================
   Display active filters
   ========================================= */

function tcRenderActiveFilters() {
    tcActiveFilters.replaceChildren();

    function addFilter(label, onRemove) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "timecanvas-filter-chip";

        button.textContent = `${label} ×`;

        button.setAttribute(
            "aria-label",
            `Remove filter: ${label}`
        );

        button.addEventListener("click", onRemove);

        tcActiveFilters.appendChild(button);
    }

    if (tcSearchInput.value.trim()) {
        addFilter(
            `Search: ${tcSearchInput.value.trim()}`,
            () => {
                tcSearchInput.value = "";
                tcUpdateSearch();
            }
        );
    }

    if (tcStyleFilter.value) {
        addFilter(
            tcStyleFilter.value,
            () => {
                tcStyleFilter.value = "";
                tcUpdateSearch();
            }
        );
    }

    if (tcPeriodFilter.value) {
        addFilter(
            `${tcPeriodFilter.value}s`,
            () => {
                tcPeriodFilter.value = "";
                tcUpdateSearch();
            }
        );
    }

    if (
        tcStartYear !== 1000 ||
        tcEndYear !== 2026
    ) {
        addFilter(
            `Timeline: ${tcStartYear}–${tcEndYear}`,
            () => {
                const resetButton =
                    document.getElementById("reset-timeline");

                if (resetButton) {
                    resetButton.click();
                }
            }
        );
    }

    tcActiveFilters.hidden =
        tcActiveFilters.children.length === 0;
}


/* =========================================
   Improved empty search feedback
   ========================================= */

function tcRenderEmptyResults() {
    const emptyState = document.createElement("div");

    emptyState.className = "timecanvas-empty-state";

    const heading = document.createElement("h3");

    heading.textContent = "No matching artworks";

    const message = document.createElement("p");

    const hasSearch = Boolean(tcSearchInput.value.trim());

    const hasFilters = Boolean(
        tcStyleFilter.value ||
        tcPeriodFilter.value ||
        tcStartYear !== 1000 ||
        tcEndYear !== 2026
    );

    if (hasSearch && hasFilters) {
        message.textContent =
            "No artworks match your search and selected filters. Try different keywords or adjust the filters.";
    } else if (hasSearch) {
        message.textContent =
            "No artworks match your search. Try another artwork title, artist, location, or descriptive keyword.";
    } else if (hasFilters) {
        message.textContent =
            "No artworks in the current collection match the selected filters or time period. Try changing the filters or date range.";
    } else {
        message.textContent =
            "No artworks are currently available in the collection.";
    }

    const actions = document.createElement("div");

    actions.className = "timecanvas-empty-actions";

    const clearButton = document.createElement("button");

    clearButton.type = "button";
    clearButton.textContent = "Clear search filters";
    clearButton.className = "timecanvas-empty-button";

    clearButton.addEventListener(
        "click",
        tcClearSearchFilters
    );

    const resetButton = document.createElement("button");

    resetButton.type = "button";
    resetButton.textContent = "Reset all filters";

    resetButton.className =
        "timecanvas-empty-button secondary";

    resetButton.addEventListener(
        "click",
        tcResetAllFilters
    );

    actions.append(clearButton, resetButton);

    emptyState.append(
        heading,
        message,
        actions
    );

    tcSearchResults.appendChild(emptyState);
}


/* =========================================
   Display artwork search results
   ========================================= */

function tcRenderResults(collection) {
    tcSearchResults.replaceChildren();

    const count = collection.length;

    tcSearchStatus.textContent =
        `${count} ${count === 1 ? "artwork" : "artworks"} found`;

    if (count === 0) {
        tcRenderEmptyResults();
        return;
    }

    collection.forEach(artwork => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "timecanvas-result-button";
        button.dataset.artworkId = String(artwork.id);

        if (artwork.image_url) {
            const image = document.createElement("img");

            image.className = "timecanvas-result-picture";
            image.src = artwork.image_url;
            image.alt = "";
            image.loading = "lazy";

            image.addEventListener("error", () => {
                image.remove();
            });

            button.appendChild(image);
        }

        const textContainer = document.createElement("span");

        textContainer.className = "timecanvas-result-text";

        const title = document.createElement("strong");

        title.textContent = artwork.title || "Untitled";

        const artistAndDate = document.createElement("span");

        artistAndDate.textContent = [
            artwork.artist || "Unknown artist",
            artwork.date_display || "Date unavailable"
        ].join(" • ");

        const movement = document.createElement("span");

        movement.className = "timecanvas-result-movement";

        movement.textContent =
            tcMovement(artwork) || "Movement unavailable";

        textContainer.append(
            title,
            artistAndDate,
            movement
        );

        button.appendChild(textContainer);

        tcSearchResults.appendChild(button);
    });
}


/* =========================================
   Update search and synchronize map
   ========================================= */

function tcUpdateSearch() {
    const matches = tcSortArtworks(tcFindMatches());

    tcRenderActiveFilters();
    tcRenderResults(matches);

    window.dispatchEvent(
        new CustomEvent("timecanvas:search-changed", {
            detail: {
                artworks: matches
            }
        })
    );
}


/* =========================================
   Load artwork collection
   ========================================= */

function tcLoadArtworks(collection) {
    if (!Array.isArray(collection)) {
        return;
    }

    tcArtworks = collection;

    tcBuildSearchIndex();
    tcPopulateFilters();
    tcUpdateSearch();
}


/* =========================================
   Preserve Hide / Show search panel
   ========================================= */

function tcToggleSearchPanel() {
    const collapsed =
        tcSearchPanel.classList.toggle("is-collapsed");

    tcSearchContent.hidden = collapsed;

    tcSearchToggle.textContent =
        collapsed ? "Show Search" : "Hide";

    tcSearchToggle.setAttribute(
        "aria-expanded",
        String(!collapsed)
    );

    window.dispatchEvent(new Event("resize"));

    if (
        typeof map !== "undefined" &&
        typeof map.invalidateSize === "function"
    ) {
        map.invalidateSize();
    }
}


/* =========================================
   Search and filter event listeners
   ========================================= */

tcSearchToggle.addEventListener(
    "click",
    tcToggleSearchPanel
);

tcSearchInput.addEventListener(
    "input",
    tcUpdateSearch
);

tcStyleFilter.addEventListener(
    "change",
    tcUpdateSearch
);

tcPeriodFilter.addEventListener(
    "change",
    tcUpdateSearch
);

tcSortFilter.addEventListener(
    "change",
    tcUpdateSearch
);

tcClearSearch.addEventListener(
    "click",
    tcClearSearchFilters
);


/* =========================================
   Artwork selection and map navigation
   ========================================= */

tcSearchResults.addEventListener("click", event => {
    const clickedButton = event.target.closest(
        "button[data-artwork-id]"
    );

    if (!clickedButton) {
        return;
    }

    const artworkId = clickedButton.dataset.artworkId;

    const selectedArtwork = tcArtworks.find(
        artwork => String(artwork.id) === artworkId
    );

    if (!selectedArtwork) {
        return;
    }

    if (typeof showArtworkDetails === "function") {
        showArtworkDetails(selectedArtwork);
    }

    if (
        typeof artworkMarkers !== "undefined" &&
        typeof timelineArtworkLayer !== "undefined" &&
        typeof map !== "undefined"
    ) {
        const marker =
            artworkMarkers.get(selectedArtwork.id) ||
            artworkMarkers.get(String(selectedArtwork.id));

        if (marker) {
            timelineArtworkLayer.zoomToShowLayer(
                marker,
                function () {
                    marker.openPopup();
                }
            );
        }
    }
});


/* =========================================
   Preserve timeline integration
   ========================================= */

window.addEventListener(
    "timecanvas:artworks-loaded",
    event => {
        tcLoadArtworks(event.detail.artworks);
    }
);

document.addEventListener(
    "timelineChange",
    event => {
        tcStartYear = Number(event.detail.startYear);
        tcEndYear = Number(event.detail.endYear);

        tcUpdateSearch();
    }
);


/* =========================================
   Initialize existing artwork data
   ========================================= */

if (
    typeof artworks !== "undefined" &&
    artworks.length > 0
) {
    tcLoadArtworks(artworks);
}