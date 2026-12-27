/* The host's C interface (host/backend.h) over the Blood code in this package. Blood owns the window
 * loop. What the host sends is queued here and Blood takes it, so Blood is never re-entered while it
 * holds its state: a host callback made from Blood may only queue. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <sys/eventfd.h>
#include <unistd.h>

#include "api.h"

#define API static

/* The Blood exports, and what Blood needs of a thread it did not start. A slice is passed as its
 * pointer and length. */
extern uint64_t rn_blood_run(uint64_t width, uint64_t height);
extern uint64_t rn_blood_measure(uint64_t host, const int32_t *words, uint64_t nwords,
                                 const uint8_t *blob, uint64_t nbytes, int64_t max_width);
extern uint64_t rn_blood_poke(uint64_t host);
extern void blood_thread_enter(void);

static rn_callbacks callbacks;
static int wake_fd = -1;
static uint32_t window_width, window_height;

/* One apply. */
typedef struct batch {
  struct batch *next;
  uint32_t nwords, nbytes;
  uint32_t *words;
  uint8_t *blob;
} batch;

/* Drawing thread only. */
static batch *first, *last;
static uint8_t *clipboard;
static uint32_t clipboard_len;
static int quit;

static pthread_mutex_t ready_lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t ready_cond = PTHREAD_COND_INITIALIZER;
static uint64_t window_host;
static _Atomic uint64_t poke_host; /* window_host, for wake to read without the lock */
static atomic_int poked;

static void *copy(const void *from, size_t n) {
  void *to = malloc(n ? n : 1);
  if (!to) abort();
  if (n) memcpy(to, from, n);
  return to;
}

static void enter_blood(void) {
  static _Thread_local int entered;
  if (!entered) {
    blood_thread_enter();
    entered = 1;
  }
}

/* The benchmark's counters (bench/probe.c, when it is preloaded). */
enum { APPLIED_AT, OPS, VISITED, PAINTS, LAYOUTS, MEASURES, DRAW_NS, APPLY_NS, HOST_NS = 13 };

static void (*probe)(int, int64_t);

static void count(int counter, int64_t n) {
  if (probe) probe(counter, n);
}

API int shim_run(const rn_callbacks *cb, uint32_t width, uint32_t height, const uint8_t *title,
                       uint32_t title_len) {
  (void)title;
  (void)title_len;
  callbacks = *cb;
  probe = (void (*)(int, int64_t))dlsym(RTLD_DEFAULT, "rn_probe_add");
  window_width = width;
  window_height = height;
  wake_fd = eventfd(0, EFD_NONBLOCK | EFD_CLOEXEC);
  if (wake_fd < 0) return 1;
  enter_blood();
  return (int)rn_blood_run(width, height);
}

API void shim_wake(void) {
  uint64_t one = 1;
  if (write(wake_fd, &one, sizeof one) != sizeof one) return;
  /* An event ends the window loop's wait, and the loop asks rn_shim_waiting. One event at a time:
   * its queue is small. Watching the descriptor with `sh.fd` also works, but taps and keys are then
   * slower (REDRAW.md). */
  uint64_t host = atomic_load(&poke_host);
  if (host && !atomic_exchange(&poked, 1)) {
    enter_blood();
    rn_blood_poke(host);
  }
}

API void shim_apply(const uint32_t *words, uint32_t nwords, const uint8_t *blob, uint32_t len) {
  batch *b = copy(&(batch){0}, sizeof(batch));
  b->nwords = nwords;
  b->nbytes = len;
  b->words = copy(words, (size_t)nwords * 4);
  b->blob = copy(blob, len);
  if (last) last->next = b;
  else first = b;
  last = b;
  count(APPLIED_AT, 0);
  if (probe) {
    int64_t ops = 0;
    for (uint32_t at = 0; at + 2 <= nwords && words[at + 1] >= 2; at += words[at + 1]) ops++;
    count(OPS, ops);
  }
}

API void shim_measure(const uint32_t *words, uint32_t nwords, const uint8_t *blob,
                            uint32_t len, int32_t max_width, int32_t *width, int32_t *height) {
  pthread_mutex_lock(&ready_lock);
  while (!window_host) pthread_cond_wait(&ready_cond, &ready_lock);
  uint64_t host = window_host;
  pthread_mutex_unlock(&ready_lock);
  count(MEASURES, 1);
  enter_blood();
  uint64_t size = rn_blood_measure(host, (const int32_t *)words, nwords, blob, len, max_width);
  *width = (int32_t)(size >> 32);
  *height = (int32_t)(size & 0xffffffffu);
}

API void shim_clipboard(const uint8_t *utf8, uint32_t len) {
  free(clipboard);
  clipboard = copy(utf8, len);
  clipboard_len = len;
}

API void shim_quit(void) {
  quit = 1;
  shim_wake();
}

uint64_t rn_shim_api(void) {
  static const rn_api api = {shim_run,     shim_wake,      shim_apply,
                             shim_measure, shim_clipboard, shim_quit};
  return (uint64_t)(uintptr_t)&api;
}

/* What Blood calls. Blood's C functions all return a value. */

/* Whether the loop has something of the host's to carry out. */
uint64_t rn_shim_waiting(void) {
  struct pollfd ready = {.fd = wake_fd, .events = POLLIN};
  return first != NULL || poll(&ready, 1, 0) > 0;
}

/* The window is open: measuring can start, and the host may start React. */
uint64_t rn_shim_ready(uint64_t host) {
  pthread_mutex_lock(&ready_lock);
  window_host = host;
  atomic_store(&poke_host, host);
  pthread_cond_broadcast(&ready_cond);
  pthread_mutex_unlock(&ready_lock);
  callbacks.resize(callbacks.ctx, (int32_t)(window_width * RN_UNIT),
                   (int32_t)(window_height * RN_UNIT), 1.0f);
  return 0;
}

static int64_t thread_cpu_ns(void) {
  struct timespec t;
  clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t);
  return (int64_t)t.tv_sec * 1000000000 + t.tv_nsec;
}

uint64_t rn_shim_drain(void) {
  uint64_t pending;
  atomic_store(&poked, 0);
  if (read(wake_fd, &pending, sizeof pending) == sizeof pending) {
    int64_t since = probe ? thread_cpu_ns() : 0;
    callbacks.wake(callbacks.ctx);
    if (probe) count(HOST_NS, thread_cpu_ns() - since);
  }
  return 0;
}

/* The sizes of the oldest batch: words in the high half, bytes in the low. 0 when there is none. */

static int64_t applying_since;

/* Around Blood's carrying out of the queued batches, to report its CPU time. */
uint64_t rn_shim_applying(uint64_t start) {
  if (start) applying_since = thread_cpu_ns();
  else {
    int64_t ns = thread_cpu_ns() - applying_since;
    count(APPLY_NS, ns);
    callbacks.applied(callbacks.ctx, ns);
  }
  return 0;
}

static int64_t drawing_since;

/* Before the draw callback. */
uint64_t rn_shim_drawing(void) {
  if (probe) drawing_since = thread_cpu_ns();
  return 0;
}

/* After it: how many nodes it went over and marks it painted, and the paragraphs laid out again
 * since the last call. */
uint64_t rn_shim_drawn(uint64_t visited, uint64_t paints) {
  if (!probe) return 0;
  count(DRAW_NS, thread_cpu_ns() - drawing_since);
  count(VISITED, (int64_t)visited);
  count(PAINTS, (int64_t)paints);
  return 0;
}

uint64_t rn_shim_laid_out(uint64_t paragraphs) {
  count(LAYOUTS, (int64_t)paragraphs);
  return 0;
}

uint64_t rn_shim_pending(void) {
  return first ? (uint64_t)first->nwords << 32 | first->nbytes : 0;
}

/* Copies the oldest batch into buffers of at least the sizes rn_shim_pending gave, and drops it. */
uint64_t rn_shim_take(int32_t *words, uint64_t nwords, uint8_t *blob, uint64_t nbytes) {
  batch *b = first;
  if (!b || nwords < b->nwords || nbytes < b->nbytes) return 0;
  if (b->nwords) memcpy(words, b->words, (size_t)b->nwords * 4);
  if (b->nbytes) memcpy(blob, b->blob, b->nbytes);
  first = b->next;
  if (!first) last = NULL;
  free(b->words);
  free(b->blob);
  free(b);
  return 1;
}

uint64_t rn_shim_quitting(void) { return (uint64_t)quit; }

/* One more than the length of the text waiting for the clipboard, or 0. */
uint64_t rn_shim_clipboard_len(void) { return clipboard ? (uint64_t)clipboard_len + 1 : 0; }

uint64_t rn_shim_clipboard_take(uint8_t *to, uint64_t len) {
  if (!clipboard || len < clipboard_len) return 0;
  memcpy(to, clipboard, clipboard_len);
  free(clipboard);
  clipboard = NULL;
  return 1;
}

uint64_t rn_shim_pointer(uint64_t phase, uint64_t tag, float x, float y) {
  callbacks.pointer(callbacks.ctx, (int32_t)phase, (int32_t)tag, (int32_t)(x * RN_UNIT),
                    (int32_t)(y * RN_UNIT));
  return 0;
}

uint64_t rn_shim_wheel(float x, float y, float dx, float dy) {
  callbacks.wheel(callbacks.ctx, (int32_t)(x * RN_UNIT), (int32_t)(y * RN_UNIT),
                  (int32_t)(dx * RN_UNIT), (int32_t)(dy * RN_UNIT));
  return 0;
}

uint64_t rn_shim_focus(uint64_t tag, uint64_t on) {
  callbacks.focus(callbacks.ctx, (int32_t)tag, (int32_t)on);
  return 0;
}

/* Blood names a field only while drawing it, and takes a focus request only while carrying out a
 * message: the draw leaves the name here and wakes the loop. */
static uint64_t found_id;

uint64_t rn_shim_found(uint64_t id) {
  found_id = id;
  shim_wake();
  return 0;
}

uint64_t rn_shim_wanted(void) {
  uint64_t id = found_id;
  found_id = 0;
  return id;
}

uint64_t rn_shim_submit(uint64_t tag) {
  callbacks.submit(callbacks.ctx, (int32_t)tag);
  return 0;
}

uint64_t rn_shim_text(uint64_t tag, const uint8_t *utf8, uint64_t len) {
  callbacks.text(callbacks.ctx, (int32_t)tag, utf8, (uint32_t)len);
  return 0;
}
