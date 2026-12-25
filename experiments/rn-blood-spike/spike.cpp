// Can a second thread measure text and wake a Blood `ui` window while the first one draws?
// Usage: spike LIBBRIDGE SCALE CJK_FONT [SECONDS [SHOT.png]]   (inside a Wayland session with grim)
#include <dlfcn.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <mutex>
#include <random>
#include <string>
#include <thread>
#include <vector>

#include "bridge.h"

#define FN(name) static decltype(&name) p_##name;
FN(bridge_open) FN(bridge_close) FN(bridge_font) FN(bridge_measure) FN(bridge_post)
FN(bridge_poll) FN(bridge_present) FN(blood_thread_enter) FN(blood_thread_leave)

using Clock = std::chrono::steady_clock;
static double ms_since(Clock::time_point t) {
  return std::chrono::duration<double, std::milli>(Clock::now() - t).count();
}
[[noreturn]] static void die(const char *what) {
  std::fprintf(stderr, "FATAL: %s\n", what);
  std::exit(2);
}

constexpr int kStrings = 10000, kWakes = 1000, kLines = 32;
constexpr uint32_t kWake = 9;  // EV_MENU: the inbox never merges two of them.
constexpr uint8_t kSans = 0, kBold = 3, kMono = 4, kCjk = 16;
constexpr float kX = 10, kPitch = 24;
static const char *kTail = " |";

struct Text {
  std::string s;
  float size;
  uint8_t face;
  int kind;
};
static const char *kKinds[] = {"latin", "code", "wide (CJK face)", "mixed (CJK face)",
                               "wide (default face)"};
constexpr int kKindCount = 5;

static void utf8(std::string &o, uint32_t c) {
  if (c < 0x80) { o += char(c); return; }
  o += char(0xE0 | (c >> 12));
  o += char(0x80 | ((c >> 6) & 0x3F));
  o += char(0x80 | (c & 0x3F));
}

static std::vector<Text> make_strings() {
  std::mt19937 rng(1);
  auto n = [&](int lo, int hi) { return lo + int(rng() % uint32_t(hi - lo + 1)); };
  const char *words[] = {"the", "Waffle", "AVATAR", "office", "fi", "flow", "To.", "Yes,", "quick",
                         "brown", "jumps", "over", "lazy", "dog", "type", "kerning", "WAVY", "1234",
                         "(a)", "\"quoted\""};
  const char *code[] = {"const", "x", "=>", "!=", "===", "->", "fn", "(y)", "{", "}", "[0]", "&&",
                        "||", "::", "// note", "<=", "0xFF", "i++", "let", "return;"};
  auto wide = [&](std::string &s, int count) {
    for (int i = 0; i < count; i++) {
      int k = n(0, 3);
      utf8(s, k == 0 ? 0x3041 + n(0, 80) : k == 1 ? 0xFF21 + n(0, 25) : 0x4E00 + n(0, 3000));
    }
  };
  std::vector<Text> out;
  for (int i = 0; i < kStrings; i++) {
    Text t{"", float(n(0, 1) ? 13 : 16), kSans, i % kKindCount};
    switch (t.kind) {
      case 0:
        t.face = n(0, 3) ? kSans : kBold;
        for (int w = n(1, 7); w > 0; w--) t.s += std::string(words[n(0, 19)]) + (w > 1 ? " " : "");
        break;
      case 1:
        t.face = kMono;
        for (int w = n(1, 8); w > 0; w--) t.s += std::string(code[n(0, 19)]) + (w > 1 ? " " : "");
        break;
      case 2:
        t.face = kCjk;
        wide(t.s, n(1, 24));
        break;
      case 3:
        t.face = kCjk;
        for (int w = n(2, 5); w > 0; w--) {
          t.s += std::string(words[n(0, 19)]) + " ";
          wide(t.s, n(1, 3));
        }
        break;
      default:
        wide(t.s, n(1, 12));
    }
    // The bar is what the screenshot check finds. The space stops it forming a ligature, and both
    // are part of the measured string, so kerning against the space is measured too.
    t.s += kTail;
    out.push_back(std::move(t));
  }
  return out;
}

struct Frame {
  std::vector<ui_engine_TextRun> runs;
  std::string text;
  void line(int row, const std::string &s, float size, uint8_t face) {
    ui_engine_TextRun r{};
    r.rect = blood_simd_f32x4{kX, row * kPitch, 760, 24};
    r.byte_off = uint32_t(text.size());
    r.byte_len = uint32_t(s.size());
    r.size_milli = uint16_t(size * 16);
    r.face = face;
    for (auto &c : r.rgba) c = 255;
    text += s;
    runs.push_back(r);
  }
};

static uint64_t host;

static uint64_t present(const Frame &f) {
  return p_bridge_present(host, f.runs.data(), f.runs.size(),
                          reinterpret_cast<const uint8_t *>(f.text.data()), f.text.size());
}
static uint64_t poll(uint64_t wait_ms, ui_engine_HostEvent *ev) {
  return p_bridge_poll(host, wait_ms, ev, 64);
}
static float measure(const std::string &s, float size, uint8_t face) {
  return p_bridge_measure(host, reinterpret_cast<const uint8_t *>(s.data()), s.size(), size, face);
}
static uint64_t font(uint8_t face, const std::string &spec) {
  return p_bridge_font(host, face, reinterpret_cast<const uint8_t *>(spec.data()), spec.size());
}

// Presents until the compositor has taken `times` frames.
static void show(const Frame &f, int times) {
  ui_engine_HostEvent ev[64];
  auto start = Clock::now();
  for (int done = 0; done < times;) {
    if (present(f)) done++;
    else poll(5, ev);
    if (ms_since(start) > 5000) die("no frame accepted for 5 s");
  }
}

struct Image {
  int w = 0, h = 0;
  std::vector<uint8_t> rgb;
  // Rightmost column in rows [y0, y1) that differs from the background, or -1.
  int right_ink(int y0, int y1) const {
    for (int x = w - 1; x >= 0; x--)
      for (int y = y0; y < std::min(y1, h); y++) {
        const uint8_t *p = &rgb[size_t(y * w + x) * 3];
        if (std::abs(p[0] - rgb[0]) + std::abs(p[1] - rgb[1]) + std::abs(p[2] - rgb[2]) > 60)
          return x;
      }
    return -1;
  }
};

static Image grab() {
  FILE *p = popen("grim -t ppm -", "r");
  if (!p) die("cannot run grim");
  Image im;
  int max = 0;
  if (std::fscanf(p, "P6 %d %d %d", &im.w, &im.h, &max) != 3 || std::fgetc(p) == EOF)
    die("grim gave no image");
  im.rgb.resize(size_t(im.w) * im.h * 3);
  if (std::fread(im.rgb.data(), 1, im.rgb.size(), p) != im.rgb.size()) die("short image");
  pclose(p);
  return im;
}

struct Wakes {
  int sent = 0, got = 0, late = 0;
  std::vector<double> ms;
};

// A second thread posts one event at a time and waits for this thread's poll to hand it over.
// A lost wake-up shows as the poll sleeping out its 2 s timeout.
static Wakes ping_pong(const Frame *draw) {
  std::mutex mu;
  std::condition_variable cv;
  int acked = -1;
  Clock::time_point posted;
  std::atomic<bool> done{false};
  Wakes w;
  std::thread waker([&] {
    p_blood_thread_enter();
    std::mt19937 rng(7);
    for (int i = 0; i < kWakes; i++) {
      std::this_thread::sleep_for(std::chrono::microseconds(rng() % 3000));
      std::unique_lock lock(mu);
      posted = Clock::now();
      lock.unlock();
      if (!p_bridge_post(host, kWake, i)) continue;
      w.sent++;
      lock.lock();
      cv.wait_for(lock, std::chrono::seconds(5), [&] { return acked >= i; });
    }
    done = true;
    p_blood_thread_leave();
  });
  ui_engine_HostEvent ev[64];
  auto start = Clock::now();
  while (!done && ms_since(start) < 300000) {
    uint64_t n = poll(2000, ev);
    for (uint64_t k = 0; k < n; k++) {
      if (ev[k].kind != kWake) continue;
      std::lock_guard lock(mu);
      double ms = ms_since(posted);
      w.ms.push_back(ms);
      w.got++;
      if (ms > 500) w.late++;
      acked = ev[k].a;
      cv.notify_one();
    }
    if (draw) present(*draw);
  }
  waker.join();
  std::sort(w.ms.begin(), w.ms.end());
  return w;
}

int main(int argc, char **argv) {
  if (argc < 4) die("usage: spike LIBBRIDGE SCALE CJK_FONT [SECONDS [SHOT.png]]");
  void *lib = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
  if (!lib) die(dlerror());
#define LOAD(name) \
  if (!(p_##name = reinterpret_cast<decltype(p_##name)>(dlsym(lib, #name)))) die("missing " #name);
  LOAD(bridge_open) LOAD(bridge_close) LOAD(bridge_font) LOAD(bridge_measure) LOAD(bridge_post)
  LOAD(bridge_poll) LOAD(bridge_present) LOAD(blood_thread_enter) LOAD(blood_thread_leave)
  const float scale = std::strtof(argv[2], nullptr);
  const std::string cjk = argv[3];
  const double seconds = argc > 4 ? std::strtod(argv[4], nullptr) : 10;
  bool pass = true;

  host = p_bridge_open(800, 800, reinterpret_cast<const uint8_t *>("spike"), 5);
  if (!host) die("window did not open");
  ui_engine_HostEvent ev[64];
  for (int i = 0; i < 20; i++) poll(20, ev);
  if (!font(kCjk, cjk)) die("CJK face did not register");
  const std::vector<Text> texts = make_strings();

  // 1. Measure on a second thread while this one draws the same strings.
  std::vector<float> width(kStrings);
  std::atomic<bool> done{false};
  long calls = 0, changed = 0;
  double first_pass_ms = 0;
  std::thread meter([&] {
    p_blood_thread_enter();
    auto start = Clock::now();
    for (int pass_no = 0; pass_no == 0 || ms_since(start) < seconds * 1000; pass_no++) {
      for (int i = 0; i < kStrings; i++, calls++) {
        const Text &t = texts[i];
        float w = measure(t.s, t.size, t.face);
        if (pass_no == 0) width[i] = w;
        else if (w != width[i]) changed++;
        // An odd size now and then makes the measurer open new faces while drawing goes on.
        if (i % 97 == 0) { measure(t.s, 8 + float((pass_no * 7 + i) % 160) / 16, t.face); calls++; }
      }
      if (pass_no == 0) first_pass_ms = ms_since(start);
    }
    done = true;
    p_blood_thread_leave();
  });
  int frames = 0, next = 0, registrations = 0;
  while (!done) {
    Frame f;
    for (int row = 0; row < kLines; row++, next = (next + 1) % kStrings)
      f.line(row, texts[next].s, texts[next].size, texts[next].face);
    if (present(f)) {
      if (++frames % 60 == 0) registrations += int(font(kCjk, cjk));
    }
    poll(1, ev);
  }
  meter.join();
  std::printf("measure+draw: %ld calls on thread 2, %d frames drawn on thread 1, %d face "
              "re-registrations; first 10000 took %.0f ms; %ld widths changed between passes\n",
              calls, frames, registrations, first_pass_ms, changed);
  pass = pass && changed == 0 && frames > 0;

  // 2. Draw every string and read its final bar's position off the screen. Against the tail drawn
  // alone, that gives how far the rest of the string pushed it.
  std::vector<double> ref(size_t(kCjk + 1) * 17, 0), tail(ref.size(), 0);
  for (uint8_t face : {kSans, kBold, kMono, kCjk})
    for (float size : {13.f, 16.f}) {
      Frame f;
      f.line(0, kTail, size, face);
      show(f, 3);
      ref[size_t(face) * 17 + size_t(size)] = grab().right_ink(0, int(kPitch * scale));
      tail[size_t(face) * 17 + size_t(size)] = measure(kTail, size, face);
    }
  struct Stat { int n = 0, bad = 0; double max = 0, sum = 0, total = 0; } stat[kKindCount];
  int control_n = 0, control_bad = 0;
  for (int first = 0; first < kStrings; first += kLines) {
    Frame f;
    int rows = std::min(kLines, kStrings - first);
    for (int row = 0; row < rows; row++)
      f.line(row, texts[first + row].s, texts[first + row].size, texts[first + row].face);
    show(f, 3);
    Image im = grab();
    for (int row = 0; row < rows; row++) {
      int i = first + row;
      const Text &t = texts[i];
      int y0 = int(std::lround(row * kPitch * scale)), y1 = int(std::lround((row + 1) * kPitch * scale));
      int right = im.right_ink(y0, y1);
      size_t key = size_t(t.face) * 17 + size_t(t.size);
      double drawn = (right - ref[key]) / scale, expect = width[i] - tail[key];
      double diff = right < 0 ? 1e9 : std::fabs(drawn - expect);
      Stat &s = stat[t.kind];
      s.n++;
      s.bad += diff > 1.0;
      s.max = std::max(s.max, diff);
      s.sum += diff;
      s.total += expect;
      if (diff > 1.0 && s.bad <= 3)
        std::printf("  mismatch #%d %s size %.0f: measured %.2f drawn %.2f \"%s\"\n", i,
                    kKinds[t.kind], t.size, expect, drawn, t.s.c_str());
      // Control: a wrong width (the sans face for mono text) must be caught by the same check.
      if (t.kind == 1 && control_n < 500) {
        control_n++;
        double wrong = measure(t.s, t.size, kSans) - measure(kTail, t.size, kSans);
        control_bad += std::fabs(drawn - wrong) > 1.0;
      }
    }
  }
  for (int k = 0; k < kKindCount; k++) {
    const Stat &s = stat[k];
    std::printf("width %-20s n=%d over-1pt=%d max=%.3f pt mean=%.3f pt (mean width %.1f pt)\n",
                kKinds[k], s.n, s.bad, s.max, s.sum / s.n, s.total / s.n);
    pass = pass && s.bad == 0;
  }
  std::printf("control (wrong face on purpose): %d of %d flagged\n", control_bad, control_n);
  pass = pass && control_bad > control_n / 2;
  if (argc > 5) {
    Frame f;
    for (int row = 0; row < kLines; row++)
      f.line(row, texts[row].s, texts[row].size, texts[row].face);
    show(f, 3);
    if (std::system((std::string("grim '") + argv[5] + "'").c_str()) != 0) die("grim failed");
  }

  // 3. Wake-ups, on an idle window and then with drawing and measuring going on.
  Frame busy;
  for (int row = 0; row < kLines; row++)
    busy.line(row, texts[row].s, texts[row].size, texts[row].face);
  for (bool loaded : {false, true}) {
    std::atomic<bool> stop{false};
    std::thread load;
    if (loaded)
      load = std::thread([&] {
        p_blood_thread_enter();
        for (int i = 0; !stop; i = (i + 1) % kStrings)
          measure(texts[i].s, texts[i].size, texts[i].face);
        p_blood_thread_leave();
      });
    Wakes w = ping_pong(loaded ? &busy : nullptr);
    stop = true;
    if (load.joinable()) load.join();
    double p50 = w.ms.empty() ? 0 : w.ms[w.ms.size() / 2];
    double p99 = w.ms.empty() ? 0 : w.ms[w.ms.size() * 99 / 100];
    double max = w.ms.empty() ? 0 : w.ms.back();
    std::printf("wake %-5s posted=%d delivered=%d late(>500ms)=%d p50=%.3f p99=%.3f max=%.3f ms\n",
                loaded ? "busy" : "idle", w.sent, w.got, w.late, p50, p99, max);
    pass = pass && w.sent == kWakes && w.got == kWakes && w.late == 0;
  }

  // 4. A burst with nobody waiting: the inbox is bounded, so count what post accepts and refuses.
  int accepted = 0, received = 0;
  std::thread burst([&] {
    p_blood_thread_enter();
    for (int i = 0; i < kWakes; i++) accepted += int(p_bridge_post(host, kWake, i));
    p_blood_thread_leave();
  });
  burst.join();
  for (int quiet = 0; quiet < 3;) {
    uint64_t n = poll(20, ev);
    quiet = n ? 0 : quiet + 1;
    for (uint64_t k = 0; k < n; k++) received += ev[k].kind == kWake;
  }
  std::printf("burst: posted=%d accepted=%d refused=%d delivered=%d\n", kWakes, accepted,
              kWakes - accepted, received);
  pass = pass && received == accepted;

  p_bridge_close(host);
  std::printf("%s\n", pass ? "PASS" : "FAIL");
  return pass ? 0 : 1;
}
