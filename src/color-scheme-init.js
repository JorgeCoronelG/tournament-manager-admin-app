// Sets the `light` / `dark` class on the body before Angular loads, to avoid a
// light flash on dark devices. Keep in sync with `AppConfigService` and
// `app-config-storage.ts` (storage key, field and values): they take over later.
(function () {
  var preference;

  try {
    preference = JSON.parse(localStorage.getItem("app.preferences.v1")).style
      .colorSchemePreference;
  } catch {
    // Nothing saved, corrupt or no storage: follow the system
  }

  if (preference !== "light" && preference !== "dark") {
    preference = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  document.body.classList.add(preference);
})();
