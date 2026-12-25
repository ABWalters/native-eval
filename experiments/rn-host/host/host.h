// What the parts of the host share: the drawing library, the drawing thread's queue and timings.
#pragma once

#include "backend.h"
#include "threads.h"

#include <react/renderer/attributedstring/AttributedString.h>
#include <react/renderer/attributedstring/ParagraphAttributes.h>

#include <atomic>
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

namespace rnhost {

struct Backend {
  int (*run)(const rn_callbacks *, uint32_t, uint32_t, const uint8_t *, uint32_t);
  void (*wake)();
  void (*apply)(const uint32_t *, uint32_t, const uint8_t *, uint32_t);
  void (*measure)(const uint32_t *, uint32_t, const uint8_t *, uint32_t, int32_t, int32_t *,
                  int32_t *);
  void (*clipboard)(const uint8_t *, uint32_t);
  void (*quit)();
};

// Time spent per part, for the benchmarks. `measure` runs on the JavaScript thread.
struct Stats {
  std::atomic<uint64_t> applyNs{0}, measureNs{0}, drawNs{0};
  std::atomic<uint64_t> applies{0}, measures{0}, frames{0};
};

inline Backend backend;
inline MainQueue mainQueue;
inline Stats stats;

inline uint64_t nowNs() {
  return std::chrono::duration_cast<std::chrono::nanoseconds>(
             std::chrono::steady_clock::now().time_since_epoch())
      .count();
}

inline uint32_t units(float points) {
  return static_cast<uint32_t>(static_cast<int32_t>(std::lround(points * RN_UNIT)));
}

// The words and strings of one apply or measure call.
struct Batch {
  std::vector<uint32_t> words;
  std::vector<uint8_t> blob;

  // Starts an op and returns where its length goes.
  size_t begin(uint32_t op) {
    words.push_back(op);
    words.push_back(0);
    return words.size() - 2;
  }
  void end(size_t at) { words[at + 1] = static_cast<uint32_t>(words.size() - at); }
  void op(uint32_t code, std::initializer_list<uint32_t> args) {
    auto at = begin(code);
    words.insert(words.end(), args);
    end(at);
  }
  void string(const std::string &s) {
    words.push_back(static_cast<uint32_t>(blob.size()));
    words.push_back(static_cast<uint32_t>(s.size()));
    blob.insert(blob.end(), s.begin(), s.end());
  }
};

// Appends the text block of `text` (see backend.h).
void encodeText(Batch &batch, const facebook::react::AttributedString &text,
                const facebook::react::ParagraphAttributes &paragraph, float insetLeft,
                float insetTop, float insetRight, float insetBottom);

uint32_t argb(const facebook::react::SharedColor &color);
int fontWeightOf(const facebook::react::TextAttributes &attributes);
int fontFamilyOf(const facebook::react::TextAttributes &attributes);

}  // namespace rnhost
