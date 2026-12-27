/* The interface between the React Native host (C++) and a drawing library: librn_null, librn_rune
 * or librn_blood. A library exports the rn_backend_* functions below.
 *
 * Numbers are int32 in 1/64 point, stored in uint32 words. Colours are 0xAARRGGBB, 0 is none.
 * Strings are (offset, length) into the UTF-8 blob that comes with the words.
 *
 * Threads: rn_backend_run owns the calling thread, the "drawing thread", and every callback runs on
 * it. wake and measure may be called from any thread; apply, clipboard and quit only from the
 * drawing thread, inside a callback.
 */
#ifndef RN_BACKEND_H
#define RN_BACKEND_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define RN_UNIT 64

/* apply() gets a stream of ops: [opcode, total words including these two, arguments...]. */
enum {
  RN_CREATE = 1, /* tag, kind */
  RN_DELETE = 2, /* tag */
  RN_INSERT = 3, /* parent, tag, index */
  RN_REMOVE = 4, /* parent, tag, index */
  RN_NODE = 5,   /* tag, then RN_NODE_WORDS of box properties */
  RN_TEXT = 6,   /* tag, then a text block */
  RN_INPUT = 7,  /* tag, then RN_INPUT_WORDS */
  RN_SCROLL = 8, /* tag, x, y: how far the node's children are scrolled */
  RN_ROOT = 9,   /* tag: the node that fills the window */
  RN_FOCUS = 10, /* tag, 0 or 1 */
  RN_CLEAR = 11, /* forget every node */
};

enum { RN_KIND_VIEW = 0, RN_KIND_TEXT = 1, RN_KIND_SCROLL = 2, RN_KIND_INPUT = 3 };

/* RN_NODE: x, y (relative to the parent), width, height, flags, background, opacity (0..1000),
 * radius top-left, top-right, bottom-right, bottom-left, border width left, top, right, bottom,
 * border colour left, top, right, bottom, shadow colour, shadow dx, dy, blur radius. */
enum { RN_NODE_WORDS = 23 };
enum {
  RN_CLIP = 1,          /* clip children to the box */
  RN_POINTER_NONE = 2,  /* neither the node nor its children take the pointer */
  RN_POINTER_BOX_NONE = 4, /* children do, the node itself does not */
  RN_POINTER_BOX_ONLY = 8, /* the node does, its children do not */
  RN_HIDDEN = 16,
};

/* A text block: align (0 left, 1 centre, 2 right), line limit (0 none), ellipsize (0 clip,
 * 1 tail), inset left, top, right, bottom, run count, then per run RN_RUN_WORDS: colour,
 * background, size, line height (0: the font's), letter spacing, weight (100..900),
 * family (0 sans, 1 monospace), style (1 italic, 2 underline, 4 strike-through), offset, length. */
enum { RN_TEXT_HEADER_WORDS = 8, RN_RUN_WORDS = 10 };

/* RN_INPUT: value offset, length, placeholder offset, length, placeholder colour, colour, size,
 * weight, family, flags (RN_INPUT_*), inset left, top, right, bottom,
 * value serial: the library replaces what the field holds when this changes, and only then. */
enum { RN_INPUT_WORDS = 15 };
enum {
  RN_INPUT_MULTILINE = 1,
  RN_INPUT_EDITABLE = 2,
  RN_INPUT_SECURE = 4,   /* show the value masked */
  RN_INPUT_SUBMITS = 8,  /* Enter calls submit */
  RN_INPUT_BLURS = 16,   /* and then the field loses the keyboard */
  RN_INPUT_AUTOFOCUS = 32,
};

typedef struct rn_callbacks {
  void *ctx;
  /* The window has its size. Also sent when it changes. */
  void (*resize)(void *ctx, int32_t width, int32_t height, float scale);
  /* rn_backend_wake was called. */
  void (*wake)(void *ctx);
  /* phase: 0 down, 1 up, 2 cancel. tag: the topmost node under the pointer that takes it. */
  void (*pointer)(void *ctx, int32_t phase, int32_t tag, int32_t x, int32_t y);
  /* dx, dy: how far the content should move, positive towards the end of the list. */
  void (*wheel)(void *ctx, int32_t x, int32_t y, int32_t dx, int32_t dy);
  /* The text of a field changed by the user. */
  void (*text)(void *ctx, int32_t tag, const uint8_t *utf8, uint32_t len);
  void (*focus)(void *ctx, int32_t tag, int32_t focused);
  /* For the benchmarks: a library that only queues in apply() reports here the drawing thread CPU
   * time it later spent carrying the batches out. */
  void (*applied)(void *ctx, int64_t cpu_ns);
  void (*closed)(void *ctx);
  /* Enter in a field whose flags have RN_INPUT_SUBMITS. */
  void (*submit)(void *ctx, int32_t tag);
} rn_callbacks;

/* Opens a window of width x height points and runs until quit. Returns 0 on success. */
int rn_backend_run(const rn_callbacks *callbacks, uint32_t width, uint32_t height,
                   const uint8_t *title, uint32_t title_len);
void rn_backend_wake(void);
/* One batch of changes. The library draws after it. */
void rn_backend_apply(const uint32_t *words, uint32_t nwords, const uint8_t *blob, uint32_t blob_len);
/* The size of a text block laid out in max_width (negative: unlimited). */
void rn_backend_measure(const uint32_t *block, uint32_t nwords, const uint8_t *blob,
                        uint32_t blob_len, int32_t max_width, int32_t *width, int32_t *height);
void rn_backend_clipboard(const uint8_t *utf8, uint32_t len);
void rn_backend_quit(void);

#ifdef __cplusplus
}
#endif
#endif
