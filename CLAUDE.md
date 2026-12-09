# CLAUDE.md

Base de dashboard con Angular 22, Angular Material 3 y Tailwind CSS 4. Lee el [README](README.md) para la visión general; aquí están las reglas que hay que respetar al modificar el código.

## Comandos

```bash
npm start              # ng serve
npm run build          # build de producción
npm test               # Vitest vía ng test (usa -- --watch=false en CI)
npm run lint           # ESLint; debe terminar sin errores ni warnings
npm run format         # Prettier; format:check lo verifica
```

Antes de dar algo por terminado: `npm run format:check && npm run lint && npm test -- --watch=false && npm run build`. El build no debe emitir warnings.

Node no siempre está instalado en la máquina: si falta, ejecuta los comandos dentro de `node:24` con Docker montando el proyecto.

## Estructura

- `src/@ui/` — kit de UI/layout (alias `@ui/*`). No debe importar nada de `src/app/`.
- `src/app/` — la aplicación: rutas, navegación, layouts.
- El prefijo de selectores es `app-` (`<app-toolbar>`), las clases CSS/variables usan `app-` (`.app-layout-poseidon`, `--app-sidenav-width`) y los símbolos `App*` (`AppConfigService`, `provideApp`).
- Estado global del layout: `AppLayoutService` (`@ui/services`). Configuración y tema en runtime: `AppConfigService` (`@ui/config`). Ambos exponen **signals de solo lectura** y métodos para mutarlos.

## Reglas de código

- Componentes standalone (es el valor por defecto; no escribas `standalone: true`) con `changeDetection: ChangeDetectionStrategy.OnPush`.
- `inject()` en lugar de inyección por constructor. Servicios con `@Service()` de `@angular/core`.
- Signals: `input()`, `output()`, `model()`, `viewChild()`, `computed()`, `effect()`. **No** uses `@Input`, `@Output`, `@ViewChild`, `@HostListener` ni `@HostBinding`; los bindings del host van en `host: {}`.
- Estado derivado de observables: `toSignal()`. Evita `| async` en templates nuevos.
- **La app es zoneless** (no existe `zone.js`). Un valor que cambie fuera de un evento del template (timers, callbacks, promesas) tiene que ser un `signal` o la vista no se actualizará. No uses `ChangeDetectorRef.markForCheck()` como parche.
- Formularios nuevos: Signal Forms (`form()` de `@angular/forms/signals` y `[formField]`), no `FormGroup`/`ngModel`.
- Enviar un formulario (Signal Forms): `FormSubmitService.submit(form, { send, onSuccess, errors })` (`shared/form-submit/form-submit.service.ts`). Solo envía si es válido y mantiene `form().submitting()` (úsalo para deshabilitar el botón; no crees un `saving` aparte). Con `errors: "form"` (peticiones con `SKIP_ERROR_NOTIFICATION`) los errores 422 se ponen en sus campos y el resto en un snackbar; por defecto el interceptor ya avisó al usuario.
- Los `mat-form-field` no llevan `subscriptSizing="dynamic"` (ni el input `subscriptSizing` en componentes propios): el tamaño fijo reserva el espacio del error y el formulario no se mueve al aparecer.
- Templates: `@if` / `@for` (con `track`) / `@switch` / `@let`. Nada de `*ngIf`, `*ngFor` ni `ngClass`/`ngStyle`; usa `[class]`/`[style]`.
- Sin `any` (usa `unknown` o genéricos): es error de ESLint.
- Los elementos interactivos son `<button type="button">` o `<a>`. No pongas `(click)` en un `div`/`span`: es error de ESLint (accesibilidad). Un fondo que solo captura clics lleva `role="presentation"`.
- Nuevas páginas: carga lazy (`loadComponent`) dentro de los `children` del layout en `app.routes.ts` y entrada en `navigation-loader.service.ts`. Si la página no es para todos los usuarios, declara su `capability` en la entrada del menú (definida en `core/auth/role-capabilities.ts`) y protege la ruta con `capabilityGuard(...)`; el backend igual debe autorizar el endpoint. Los `path` de las rutas van en español (ej. `recuperar-contrasena`), sin tildes ni `ñ`.
- Providers de inicialización: `provideEnvironmentInitializer()`. `ENVIRONMENT_INITIALIZER` está deprecado.
- Formato lo decide Prettier (`.prettierrc.json`); no lo discutas ni lo formatees a mano. No edites archivos generados.

## Estilos

- Sass siempre con `@use` (o `meta.load-css`), **nunca `@import`**.
- Los colores salen de `themes` en `src/@ui/tailwind/tailwind.config.ts` → variables CSS (plugin `@ui/tailwind/plugins/themes.ts`) → tokens `--mat-sys-*` en `@ui/styles/_themes.scss`. No hardcodees colores en componentes: usa las clases de Tailwind (`bg-primary-600`, `text-default`) o las variables `--app-*`.
- Contraste mínimo 4.5:1 en claro y oscuro. Texto o ícono de color: `text-primary-600 dark:text-primary-400`, `text-red-600 dark:text-red-400`. No atenúes texto con `opacity-*` ni con `text-gray-400`: usa `text-secondary`, o `app-muted` en una fila o tarjeta apartada (retirado, no clasificado). Hay un solo tema (el verde de Velto) y un solo layout.
- Angular Material 3: solo `primary` viene de serie. `color="accent"` y `color="warn"` funcionan únicamente en botones y `mat-icon` (`partials/plugins/@angular/material/_button.scss` y `_icon.scss`).
- Overrides de tokens de Material (`mat.*-overrides`) van dentro de `body`, no de `:root`: las variables que referencian a otras se resuelven donde se declaran.
- Los breakpoints se definen solo en `src/@ui/tailwind/breakpoints.ts`. En HTML usa `sm:`/`max-sm:`/`lg:`; en SCSS, `@variant lg { }` y `theme(--breakpoint-lg)` (nunca `theme("screens.lg")`, que ignora la config); en TypeScript, `mediaUp`/`mediaDown`. No escribas píxeles de breakpoint a mano.
- Tailwind 4 se usa con la config JS (`@config`). Un SCSS con `@apply` o `theme()` necesita `@reference` a `src/@ui/styles/tailwind.css` en su primera línea; prefiere clases en el HTML en código nuevo. No importes Tailwind con `layer()`: las utilidades deben quedar sin capa para ganar a Material.
- Los plugins de Tailwind usan `plugin` de `@ui/tailwind/utils/plugin` (no `tailwindcss/plugin` directo) y no pueden usar `e()`.
- Los estilos globales y de Material viven en `@ui/styles`; los de un componente, junto al componente.
- Los tooltips salen arriba del elemento: es el valor por defecto (`MAT_TOOLTIP_DEFAULT_OPTIONS` en `@ui/app.provider.ts`), no pongas `matTooltipPosition="above"`.
- Botones de acción de tabla: ícono neutro que toma color (y su círculo de hover) solo al pasar el cursor, con `app-action-primary`, `app-action-danger` o `app-action-success` (`@ui/styles/partials/_table-actions.scss`); no uses `color` en el `mat-icon`. Las mismas clases sirven en un botón con texto (`mat-button`): neutro hasta el hover, cuando texto e ícono toman el color. Para un botón más pequeño (alto, texto e ícono) usa `app-button-compact`.

## Páginas de listado con tabla

Toda tabla nueva sigue la estructura de `features/users/users-list`: la página ocupa el alto de la pantalla, la tarjeta de la tabla mide lo que mide su contenido y, al llegar al borde, la tabla hace scroll por dentro mientras los filtros y el paginador siguen a la vista. Las clases viven en `@ui/styles/partials/_layout.scss`; no repliques flex/`min-h-0` a mano.

- Host del componente de la página: `host: { class: "app-page-fill" }`.
- Tarjeta que contiene la tabla: `class="app-table-card bg-foreground rounded shadow"`.
- Contenedor directo de la `<table>`: `class="app-table-scroll"`.
- Dentro de la tarjeta van, como hijos directos, la barra de progreso, el contenedor `app-table-scroll`, los mensajes de error/vacío y el `mat-paginator`.
- Los filtros o botones van fuera de la tarjeta, como hijos de `app-page-layout-content`.
- Estado de la lista: `listState({ filters, defaultSort, load })` (`shared/list-state/list-state.ts`) en un campo del componente. Da `rows`, `total`, `resource`, `paging`, `sortState`, `hasFilters`, `sort` y `changePage` (cambiar un filtro o el orden vuelve a la página 1). Los filtros son un `signal` con `""` como valor vacío, y el formulario de filtros (`form(...)`, con su `debounce`) se crea en el componente.
- Petición de la lista: `paginatedResource<T, Q>(url, query, filterParams)` (`core/http/paginated-resource.ts`) en la clase de API; `filterParams` mapea los filtros a los params del backend. La query es `Filtros & PageQuery`.
- Mensaje de tabla vacía: `table.empty` (sin filtros) o `table.emptyFiltered` (con búsqueda o filtros activos), compartidos en `es.json`; no crees una clave `empty` por tabla.
- La acción de alta (botón "Nuevo/Agregar/Inscribir") vive solo arriba, junto a los filtros. El estado vacío de la tabla es solo un mensaje: no repitas el botón dentro de la tarjeta.
- Cabecera fija: `<tr *matHeaderRowDef="columns; sticky: true" mat-header-row>`.
- Por debajo de 28rem de alto, la página vuelve a hacer scroll normal (piso definido en `_layout.scss`).

## Verificar cambios de UI

`npm run e2e:docker` levanta `ng serve` + Playwright en Docker y corre: flujos (usuarios, preferencias, sidenav, 404), accesibilidad (axe, claro y oscuro) y regresión visual (`e2e/__screenshots__`). No hay backend en el stack: las pruebas simulan sus endpoints con `mockUsersApi` y `makeUsers` (`e2e/support.ts`); haz lo mismo con los de cada módulo nuevo. Tras un cambio visual **intencional** regenera con `sh scripts/e2e-docker.sh --update-snapshots=all` y revisa las imágenes en el diff (sin `=all`, Playwright solo reescribe las que superan la tolerancia). La versión de `@playwright/test` (en `e2e/package.json`) debe coincidir con la imagen de `docker-compose.e2e.yml`.

## Datos, i18n y entornos

- API: `SettingsService.api("/ruta")` compone la URL; `apiUrl` sale de `src/environments/*` y `config.json` lo sobrescribe en runtime. Lecturas con `httpResource`, escrituras con `HttpClient`. El `value()` de un recurso **lanza** si está en error (`?.` no lo evita): léelo con `resourceValue(ref)` (`core/http/resource-value.ts`) o tras `hasValue()`, también en plantillas (expón un `computed`). En pruebas, un recurso simulado necesita `hasValue`. `errorInterceptor` muestra el snackbar (se evita con `SKIP_ERROR_NOTIFICATION`).
- Notificaciones tras una acción: `SnackbarService.notifySuccess("clave.i18n")` y `notifyFailure(error)` (mensaje del backend o genérico por estado). El snackbar no tiene botón de acción: solo ícono y mensaje, y se cierra solo. No armes `snackbar.success/error` + `failureMessage` a mano.
- Confirmar una acción destructiva: `ConfirmDialogService.confirm({ key: "users.delete", params })` (`shared/confirm-dialog/`), con las claves `<key>.title`, `<key>.message` y `<key>.confirm` en `es.json`; devuelve un `Observable<boolean>`. No abras `ConfirmDialogComponent` a mano.
- i18n con Transloco: textos en `src/assets/i18n/{en,es}.json`, pipe `| transloco`; las etiquetas de navegación y los `title` de las rutas son claves. Todo texto visible nuevo debe estar en ambos idiomas.

## Docker y seguridad

- La imagen `prod` es `nginx-unprivileged` en el puerto 8080. Al arrancar genera `/config.json` (`apiUrl`) y la CSP (`connect-src`) desde la variable `API_URL` (`nginx/40-runtime-config.sh`); la plantilla de cabeceras es `nginx/security-headers.inc.template`. `nginx/` está excluido de Prettier a propósito.
- El build de producción tiene `inlineCritical: false` a propósito: el CSS crítico inline necesita un `onload` inline que la CSP bloquea.

## Autenticación

Ya existe, con token Bearer contra el backend (`core/auth/`):

- `AuthTokenService` guarda el token (`localStorage`) y `auth-token.interceptor.ts` lo envía en `Authorization`. `AuthSessionService.isAuthenticated()` lo valida con `/user` y carga el usuario en `CurrentUserService`.
- `session-expired.interceptor.ts` cierra la sesión ante un 401; una petición donde el 401 es una respuesta normal usa `KEEP_SESSION_ON_401`.
- Guards: `guestGuard` (login, recuperar contraseña, activar cuenta), `authGuard` (rutas de `dashboard`) y `capabilityGuard(...)` por permiso.
- Roles y permisos: `role.model.ts` y `role-capabilities.ts`. El menú y las rutas usan `capability`; el backend igual autoriza.
- Liga activa: `LeagueContextService` (`core/league-context/`) decide la liga según el usuario y la capacidad `leagues.select`.
- No subas Angular a una mayor nueva sin una migración planificada (Dependabot ignora las mayores).
