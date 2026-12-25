/* librn_blood.so: the host's C interface, forwarded to the Blood library. */
#include "api.h"

extern uint64_t rn_blood_api(void);

#define API __attribute__((visibility("default")))

static const rn_api *api(void) { return (const rn_api *)(uintptr_t)rn_blood_api(); }

API int rn_backend_run(const rn_callbacks *callbacks, uint32_t width, uint32_t height,
                       const uint8_t *title, uint32_t title_len) {
  return api()->run(callbacks, width, height, title, title_len);
}
API void rn_backend_wake(void) { api()->wake(); }
API void rn_backend_apply(const uint32_t *words, uint32_t nwords, const uint8_t *blob,
                          uint32_t blob_len) {
  api()->apply(words, nwords, blob, blob_len);
}
API void rn_backend_measure(const uint32_t *block, uint32_t nwords, const uint8_t *blob,
                            uint32_t blob_len, int32_t max_width, int32_t *width, int32_t *height) {
  api()->measure(block, nwords, blob, blob_len, max_width, width, height);
}
API void rn_backend_clipboard(const uint8_t *utf8, uint32_t len) { api()->clipboard(utf8, len); }
API void rn_backend_quit(void) { api()->quit(); }
