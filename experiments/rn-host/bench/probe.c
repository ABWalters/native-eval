/* LD_PRELOAD probe for bench/redraw.py. It counts what goes to the GPU and to HarfBuzz from outside
 * the libraries, takes the drawing library's own counts (rn_probe_add), and writes one JSON line
 * per
 * present to RNHOST_PROBE. Build: see redraw.py. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <webgpu/webgpu.h>

/* In the order of rn_probe_add's counters (blood/shim.c). */
enum { APPLIED_AT, OPS, VISITED, PAINTS, LAYOUTS, MEASURES, DRAW_NS, APPLY_NS,
       COPY_BYTES, WRITE_BYTES, TEXTURE_BYTES, SHAPES, APPLIED_THREAD_NS, HOST_NS, COUNTERS };
static const char *names[COUNTERS] = {"applied_at", "ops", "visited", "paints", "layouts",
    "measures", "draw_ns", "apply_ns", "copy_bytes", "write_bytes", "texture_bytes", "shapes",
    "applied_thread_ns", "host_ns"};
static _Atomic int64_t counts[COUNTERS];

static int64_t now(clockid_t clock) {
  struct timespec t;
  clock_gettime(clock, &t);
  return (int64_t)t.tv_sec * 1000000000 + t.tv_nsec;
}

void rn_probe_add(int counter, int64_t n) {
  if (counter < 0 || counter >= COUNTERS) return;
  if (counter == APPLIED_AT) {
    /* The first apply since the last present: where this frame's latency starts. */
    int64_t none = 0;
    if (atomic_compare_exchange_strong(&counts[APPLIED_AT], &none, now(CLOCK_MONOTONIC)))
      atomic_store(&counts[APPLIED_THREAD_NS], now(CLOCK_THREAD_CPUTIME_ID));
  } else {
    atomic_fetch_add(&counts[counter], n);
  }
}

/* The drawing library is opened with RTLD_LOCAL, so RTLD_NEXT does not see what it links to. */
static void *find(const char *library, const char *name) {
  void *handle = dlopen(library, RTLD_LAZY | RTLD_NOLOAD);
  void *symbol = handle ? dlsym(handle, name) : NULL;
  if (!symbol) {
    fprintf(stderr, "probe: no %s in %s\n", name, library);
    abort();
  }
  return symbol;
}

#define REAL(name) \
  static __typeof__(name) *real; \
  if (!real) real = (__typeof__(name) *)find("libwgpu_native.so", #name)

void wgpuCommandEncoderCopyBufferToBuffer(WGPUCommandEncoder e, WGPUBuffer s, uint64_t so,
                                          WGPUBuffer d, uint64_t dof, uint64_t size) {
  REAL(wgpuCommandEncoderCopyBufferToBuffer);
  atomic_fetch_add(&counts[COPY_BYTES], (int64_t)size);
  real(e, s, so, d, dof, size);
}
void wgpuQueueWriteBuffer(WGPUQueue q, WGPUBuffer b, uint64_t at, void const *data, size_t size) {
  REAL(wgpuQueueWriteBuffer);
  atomic_fetch_add(&counts[WRITE_BYTES], (int64_t)size);
  real(q, b, at, data, size);
}
void wgpuQueueWriteTexture(WGPUQueue q, WGPUTexelCopyTextureInfo const *to, void const *data,
                           size_t size, WGPUTexelCopyBufferLayout const *layout,
                           WGPUExtent3D const *extent) {
  REAL(wgpuQueueWriteTexture);
  atomic_fetch_add(&counts[TEXTURE_BYTES], (int64_t)size);
  real(q, to, data, size, layout, extent);
}

typedef struct hb_font_t hb_font_t;
typedef struct hb_buffer_t hb_buffer_t;
void hb_shape(hb_font_t *font, hb_buffer_t *buffer, const void *features, unsigned int n) {
  static void (*real)(hb_font_t *, hb_buffer_t *, const void *, unsigned int);
  if (!real) real = find("libharfbuzz.so.0", "hb_shape");
  atomic_fetch_add(&counts[SHAPES], 1);
  real(font, buffer, features, n);
}

WGPUStatus wgpuSurfacePresent(WGPUSurface surface) {
  REAL(wgpuSurfacePresent);
  static FILE *out;
  if (!out && getenv("RNHOST_PROBE")) out = fopen(getenv("RNHOST_PROBE"), "w");
  WGPUStatus status = real(surface);
  if (out) {
    fprintf(out, "{\"at\": %ld, \"thread_ns\": %ld, \"process_ns\": %ld", now(CLOCK_MONOTONIC),
            now(CLOCK_THREAD_CPUTIME_ID), now(CLOCK_PROCESS_CPUTIME_ID));
    for (int i = 0; i < COUNTERS; i++)
      fprintf(out, ", \"%s\": %ld", names[i], atomic_exchange(&counts[i], 0));
    fprintf(out, "}\n");
    fflush(out);
  }
  return status;
}
