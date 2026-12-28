# Admin SOLID refactor

## دليل التغيير

تخص هذه المراجعة نسخة الأدمن المعزولة. مسارات المتصفح ونموذج الحجز وقاعدة البيانات بقيت كما هي. ما تغيّر هو مكان تنفيذ كل مسؤولية وعقد الأخطاء عند حفظ المخطط.

- عند تتبّع حجز أو تعديل إتاحة كرسي، ابدأ من [SeatBlockController](../src/main/java/com/eventticketing/admin/web/SeatBlockController.java) ثم [SeatAvailabilityClient](../src/main/java/com/eventticketing/admin/client/SeatAvailabilityClient.java). إذا سبق زبون وحجز الكرسي، يرجع المشرف لخريطة نفس الفعالية بوضع الإدارة مع تنبيه. القرار النهائي والأقفال في الباك إند.
- عند تعديل قاعة، يمرّ حفظ كل المحرّرات عبر [layout-save.js](../src/main/resources/static/js/layout-save.js). كود التأكيد هو `TABLE_CHANGE_CONFIRMATION_REQUIRED`. بعد موافقة الأدمن يُرسل نفس المخطّط مرة ثانية مع علم التأكيد. إلغاء الرسالة يبقي المسوّدة. بعد الترقية أعد تحميل تبويب المحرّر حتى يستخدم الملفات الجديدة.
- عند تعديل هندسة المدرّج، راجع [hall-room-plan.js](../src/main/resources/static/js/hall-room-plan.js). للحركة المشتركة بين السطح والأقسام راجع [layout-geometry.js](../src/main/resources/static/js/layout-geometry.js).
- عند تتبّع استيراد تذاكر Excel، خدمة [ImportPreviewService](../src/main/java/com/eventticketing/admin/service/ImportPreviewService.java) تتحقق من صلاحية الإيصال وبصمة الملف والفعالية. تستعمل [SessionImportReceipts](../src/main/java/com/eventticketing/admin/web/SessionImportReceipts.java) الإيصال مرة واحدة ضمن جلسة المشرف.
- تحت [client](../src/main/java/com/eventticketing/admin/client) صار لكل مجال عميل محدّد. مثال ذلك `EventClient` للفعاليات و`HallClient` للقاعات و`TableSalesClient` لبيع الطاولات. يضيف `AdminAccess` مفتاح الاتصال للطلبات المحمية فقط.

## Scope and conventions

The baseline is admin revision `36aff1d`. This is an implementation refactor of the Spring MVC admin and its browser editors. No schema changes, production configuration changes, signature changes, deployment, or phone updates are involved. The branch changes the status propagated for failed seat-layout saves. See the compatibility section before rollout.

The following paths use `src/main/java/com/eventticketing/admin` as the Java root and `src/main/resources/static/js` as the browser root. Controllers own binding, scoped session access through adapters, view selection, CSRF-protected routes and output. Clients own outbound HTTP. Services own reusable decisions and workflows. Interfaces are limited to genuine variability such as the video streaming sink and the JDK clock used by approval policy.

## Where to change a feature

| Responsibility | Java entry point | Downstream owner |
|---|---|---|
| List, create, edit, clone and delete halls | `web/HallController` | `client/HallClient`, `service/InitialSeatLayoutService` |
| Event fields and layout confirmation | `web/EventController` | `web/EventFormMapper`, `web/LayoutSwitchReview`, `client/EventClient` |
| Section prices | `web/EventPricingController` | `EventClient` and `HallClient` for the effective layout |
| Event poster | `web/EventImageController` | `client/ImageUploadClient` |
| Organizer and preset management | `web/OrganizerController`, `web/LayoutPresetController` | `client/OrganizerClient`, `client/LayoutPresetClient` |
| Dashboard | `web/DashboardController` | Dedicated event, hall and organizer clients |
| Live map, booking report and operation timeline | `web/LiveBookingController`, `web/BookingReportController`, `web/BookingActivityController` | `client/BookingReportClient` and `EventClient` |
| Close and reopen seats | `web/SeatBlockController` | `client/SeatAvailabilityClient` |
| Import and approve an external workbook | `web/TicketInventoryController` | `client/TicketInventoryClient`, `service/ImportPreviewService`, `web/SessionImportReceipts` |
| Sale mode and table overrides | `web/TableSalesController` | `client/TableSalesClient` and `TicketInventoryClient` for the external-stock check |
| Hall and event appearance | `web/AppearanceController` | `client/AppearanceClient`, `HallClient`, `client/StadiumMediaClient` |
| Video and viewer assets | `web/HallVideoController`, `web/AppearanceViewerController` | `client/HallVideoClient`, `client/ViewerAssetClient` |
| Architecture list and enablement | `web/ArchitectureController` | `client/ArchitectureClient` |

`TicketingClient` was removed. Its 30 operations are partitioned across five clients. Client constructors receive the shared Spring `RestClient` and, where necessary, `AdminAccess`. The latter reads the existing key in one place. The credential is attached explicitly to protected calls. Do not register it as a default REST header. Viewer resources, public uploads and catalog reads share this transport. `StadiumMediaClient.preview` streams through a callback inside the open response, forwards a validated single byte range and lets the controller select response headers.

## Layout saves and compatibility

1. The classic canvas and V2 apply path in `seat-layout.js` and the builder in `hall-studio.js` share `layout-save.js`. Both HTML templates load this script first. Keep the versioned asset names in sync when changing the protocol.
2. The first POST to `/halls/{id}/seats` removes any imported confirmation flag. `HallController.updateSeats` forwards the request to the backend PUT. `TicketingClientConfig` reads the optional error code alongside the upstream status and message.
3. The browser receives the actual upstream status, a UTF-8 plain-text error body and an optional `X-Ticketing-Error-Code` header. Previously the proxy returned 400 for every API error. An upstream 422 now remains 422. Backend 5xx details are masked and transport failures produce 502.
4. Only the confirmation code `TABLE_CHANGE_CONFIRMATION_REQUIRED` on 400, 409 or 422 offers an explicit retry. Older untagged responses can use the exact prefix `Confirm table changes:` on 400 or 422. A different explicit code always wins over text. A canceled prompt leaves the editor draft intact. A second rejection propagates directly.
5. A confirmed save uses the original serialized snapshot with `confirmTableChanges=true`, the same CSRF headers and same-origin credentials. This binds the retry to the local draft. It does not create a server-side revision lock. The backend must revalidate eligibility and booked-seat protections. Session redirects and non-JSON success pages are rejected.
6. Refresh already-open editor tabs when rolling out. The older canvas only recognized a 400 and a specific English prefix. HTML and browser scripts should be released together.

### Removing the last seated surface

- In Hall Builder, [requestSurfaceDeletion](../src/main/resources/static/js/hall-surfaces.js) asks for confirmation using the saved name and key. Cancellation preserves the draft. Undo and redo restore the draft and its approvals together. Starting from Blank or Demo asks again at save time for any additional saved surfaces being replaced.
- [surfaceSavePayload](../src/main/resources/static/js/hall-surfaces.js) sends only keys that were explicitly approved and are still absent. [readLayout](../src/main/resources/static/js/hall-shared.js) starts with no approvals. The exported hall design contains no authorization to delete content.
- In V2, applying an edit updates the local draft. [seat-layout.js](../src/main/resources/static/js/seat-layout.js) computes the removal list from the saved stands when the operator saves. Importing a JSON file cannot pre-approve a deletion. Canceling the save leaves the draft editable.
- The admin forwards the optional `confirmedRemovedSurfaceKeys` array to the backend. The independent table-change retry preserves the reviewed keys. A 409 for stale keys requires reloading the saved design. A 422 can indicate a booking, an imported ticket or the loss of all capacity for a published event. These refusals leave the saved design unchanged.

Release the updated admin and backend together. For a smoke test, create and save a draft hall with one surface and two chairs. Cancel deletion once, then confirm, undo, redo, save and reopen. Verify that the room still exists with no surfaces or chairs. Repeat on a separate published test event and verify that removing all capacity is refused. See `hall-roundtrip.test.mjs`, `studio-stands.test.js`, `layout-save.test.js` and `HallLayoutsTest`.

## Prices, publication and Inside mode

[PricingOrder](../src/main/java/com/eventticketing/admin/web/PricingOrder.java) compares numeric runs in names by value, including Latin, Arabic-Indic and Eastern Arabic-Indic digits. IDs break ties. [EventPricingController](../src/main/java/com/eventticketing/admin/web/EventPricingController.java) uses the event's pinned layout, excludes empty sections and restores submitted values by section ID on rejection. Labels and booking modes always come from the layout. [EventController](../src/main/java/com/eventticketing/admin/web/EventController.java) applies the same ordering to the saved price summary. Neither path renumbers seats or changes API ordering.

The backend returns 409 when publishing or rescheduling would collide with another public event in the same physical hall. The event form and status page display the conflicting ID. [events-ar.js](../src/main/resources/static/js/i18n/events-ar.js) translates the message while preserving the ID. A different layout of the same venue still uses the same time slot.

[hall-studio.js](../src/main/resources/static/js/hall-studio.js) uses an eligible chair for Inside mode, then tries an in-room position through the shared viewer helper. [appearance.js](../src/main/resources/static/js/appearance.js) includes the room scene even if the hall has no inventory. Release these modules with the matching backend viewer files, especially the new `hallEntry` export in `stage-guide.js`. Verify an empty hall, a U-shaped hall and a free stage after saving and reopening.

## Geometry and inventory guarantees

- `hall-room-plan.js` calculates stage-relative bands in metres, including circular and linear rows, mirrored side terraces, the rear level and balcony. It returns the existing tuple format used by `surfaceBands`. Wall clipping, interaction, preview and disposal of Three.js objects remain in the studio.
- `layout-geometry.js` owns layout readback decisions, inferred stand outlines and the baseline used to move a stand and all of its sections without accumulating drift. The existing editor facade still exposes these operations. The two legacy editors continue to use their window facades for selection and history.
- `InitialSeatLayoutService` translates legacy row and column pairs after the backend creates the hall and generates seat IDs. These are two separate requests. If applying coordinates fails, the operator can edit the already-created hall.
- `ImportPreviewService` checks the preview result, event, receipt, explicit verification, SHA-256 digest and 600-second expiry using an injected UTC clock. The session stores no workbook. `SessionImportReceipts.consume` performs verification and removal under the same session mutex before remote confirmation. On an uncertain confirmation result the operator must check inventory and preview again. The mutex is local to the session in this JVM. A distributed session store would need its own atomic consume operation.

## Verification

With Java 25, Maven 3.9.16, the already-cached dependencies and Node 24, run from this repository in PowerShell.

```powershell
$agent = "$env:USERPROFILE\.m2\repository\org\mockito\mockito-core\5.14.2\mockito-core-5.14.2.jar"
mvn -o test "-DargLine=-javaagent:$agent"
$tests = (Get-ChildItem src/test/js/*.test.js,src/test/js/*.test.mjs).FullName
node --test $tests
node --check src/main/resources/static/js/hall-studio.js
```

The explicit test agent avoids runtime Mockito attachment on this Windows machine. Update its path if the project changes Mockito version.

| Suite | Result | Relevant assertions |
|---|---|---|
| Maven | 63 passed | `AdminContractsTest` uses the production HTTP error handler with a mock backend. It checks Arabic error text, typed confirmation, untagged conflict, redacted server failure, seat conflict and network failure, exact receipt expiry and concurrent confirmation. `HallLayoutsTest` checks the explicit second request after a 422. |
| Node | 260 passed | `layout-save.test.js` covers the typed and legacy protocol, cancellation, unrelated errors, CSRF, immutable retries and expired sessions. `hall-room-plan.test.mjs` covers side elevation, balcony clearance, ring geometry and front clearance. Existing round-trip, editor and report tests also ran. |

An additional local comparison exercised 576 combinations of row mode, rotation, stage position, room depth and terrace choices against the baseline formulas. Band metadata, heights, sampled positions and span endpoints matched exactly. This comparison sampled the calculations. It did not render a browser or perform a live booking.

For acceptance on a separate test deployment, open both editors in fresh tabs, check a cancellation and an approved save, reopen a curved layout, exercise a booking conflict from the live map and seek inside a stadium video. Check that the player receives 206 on a supported range. These live checks are outside the isolated automated run.
