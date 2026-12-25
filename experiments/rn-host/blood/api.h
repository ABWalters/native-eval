/* The entry points of the host's C interface as a table, which the Blood library hands out: it only
 * exports its `@export` functions. */
#include "backend.h"

typedef struct rn_api {
  int (*run)(const rn_callbacks *, uint32_t, uint32_t, const uint8_t *, uint32_t);
  void (*wake)(void);
  void (*apply)(const uint32_t *, uint32_t, const uint8_t *, uint32_t);
  void (*measure)(const uint32_t *, uint32_t, const uint8_t *, uint32_t, int32_t, int32_t *,
                  int32_t *);
  void (*clipboard)(const uint8_t *, uint32_t);
  void (*quit)(void);
} rn_api;
