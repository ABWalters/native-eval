// usage: rnhost <librn_*.so> <bundle> [--size WxH] [--title T]
// Environment: RNHOST_RELOADS=n reloads the app n times once it shows RNHOST_READY, then quits.
// RNHOST_STATS=file writes the CPU times there on SIGUSR1 and on exit. RNHOST_BOXES=file writes
// the mounted boxes there after each change.
#include "runtime.h"

#include <dlfcn.h>
#include <unistd.h>

#include <csignal>
#include <cstring>
#include <thread>

namespace rnhost {
namespace {

struct App {
  std::string bundle;
  Screen screen;
  Mounting mounting;
  std::unique_ptr<Runtime> runtime;
  int reloads = 0, done = 0;
  std::string ready = "#00000";
};

void checkReload(App &app) {
  if (app.reloads == 0 || !app.mounting.hasText(app.ready)) return;
  fprintf(stderr, "mounted %d: %zu views\n", app.done, app.mounting.size());
  if (app.done == app.reloads) return backend.quit();
  app.done++;
  app.runtime->reload();
}

// Counts the drawing thread's CPU time inside the host.
struct InHost {
  uint64_t start = cpuNs();
  ~InHost() { stats.callbackNs += cpuNs() - start; }
};

// Every callback ends here: the queued work runs, which includes sending events.
void settle(App &app) { mainQueue.drain(); }

void onResize(void *ctx, int32_t width, int32_t height, float scale) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  if (app.runtime) return;
  app.screen = {static_cast<float>(width) / RN_UNIT, static_cast<float>(height) / RN_UNIT, scale};
  app.runtime = std::make_unique<Runtime>(app.bundle, app.screen, app.mounting);
  app.runtime->start();
  settle(app);
}

void onWake(void *ctx) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  settle(app);
  checkReload(app);
}

float points(int32_t v) { return static_cast<float>(v) / RN_UNIT; }

void onPointer(void *ctx, int32_t phase, int32_t tag, int32_t x, int32_t y) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  app.mounting.pointer(phase, tag, points(x), points(y));
  settle(app);
}
void onWheel(void *ctx, int32_t x, int32_t y, int32_t dx, int32_t dy) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  app.mounting.wheel(points(x), points(y), points(dx), points(dy));
  settle(app);
}
void onText(void *ctx, int32_t tag, const uint8_t *utf8, uint32_t len) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  app.mounting.text(tag, std::string(reinterpret_cast<const char *>(utf8), len));
  settle(app);
}
void onFocus(void *ctx, int32_t tag, int32_t focused) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  app.mounting.focus(tag, focused != 0);
  settle(app);
}

void onSubmit(void *ctx, int32_t tag) {
  InHost timed;
  auto &app = *static_cast<App *>(ctx);
  app.mounting.submit(tag);
  settle(app);
}
void onApplied(void *, int64_t ns) { stats.applyNs += ns; }
void onClosed(void *) { backend.quit(); }

template <typename T>
void load(void *library, T &target, const char *name) {
  target = reinterpret_cast<T>(dlsym(library, name));
  if (!target) {
    fprintf(stderr, "missing %s\n", name);
    exit(2);
  }
}

clockid_t drawingClock;

// Draw is what the drawing thread spent outside the host's callbacks and not applying.
void writeStats(const char *path) {
  auto drawing = cpuNs(drawingClock);
  uint64_t apply = stats.applyNs, inside = stats.callbackApplyNs, callbacks = stats.callbackNs;
  uint64_t deferred = apply - inside;
  uint64_t other = callbacks + deferred;
  std::string part = std::string(path) + ".part";
  FILE *file = fopen(part.c_str(), "w");
  if (!file) return;
  fprintf(file,
          "{\"apply_ns\": %lu, \"measure_ns\": %lu, \"draw_ns\": %lu, \"host_ns\": %lu, "
          "\"drawing_thread_ns\": %lu, \"process_ns\": %lu, \"applies\": %lu, \"measures\": %lu}\n",
          apply, stats.measureNs.load(), drawing > other ? drawing - other : 0,
          callbacks > inside ? callbacks - inside : 0, drawing, cpuNs(CLOCK_PROCESS_CPUTIME_ID),
          stats.applies.load(), stats.measures.load());
  fclose(file);
  rename(part.c_str(), path);
}

// Call before any other thread starts, so that all of them leave SIGUSR1 to this one.
void watchStats(const char *path) {
  pthread_getcpuclockid(pthread_self(), &drawingClock);
  sigset_t set;
  sigemptyset(&set);
  sigaddset(&set, SIGUSR1);
  pthread_sigmask(SIG_BLOCK, &set, nullptr);
  std::thread([set, path] {
    int signal = 0;
    while (sigwait(&set, &signal) == 0) writeStats(path);
  }).detach();
}

}  // namespace
}  // namespace rnhost

int main(int argc, char **argv) {
  using namespace rnhost;
  if (argc < 3) {
    fprintf(stderr, "usage: %s <librn_*.so> <bundle> [--size WxH] [--title T]\n", argv[0]);
    return 2;
  }
  uint32_t width = 390, height = 844;
  std::string title = "rnhost";
  for (int i = 3; i + 1 < argc; i += 2) {
    if (!strcmp(argv[i], "--size")) sscanf(argv[i + 1], "%ux%u", &width, &height);
    if (!strcmp(argv[i], "--title")) title = argv[i + 1];
  }
  if (const char *path = getenv("RNHOST_STATS")) watchStats(path);
  void *library = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
  if (!library) {
    fprintf(stderr, "%s\n", dlerror());
    return 2;
  }
  load(library, backend.run, "rn_backend_run");
  load(library, backend.wake, "rn_backend_wake");
  load(library, backend.apply, "rn_backend_apply");
  load(library, backend.measure, "rn_backend_measure");
  load(library, backend.clipboard, "rn_backend_clipboard");
  load(library, backend.quit, "rn_backend_quit");
  mainQueue.setWake(backend.wake);

  // Never destroyed: at exit the process takes JavaScript with it, as on iOS and Android.
  auto *app = new App();
  app->bundle = argv[2];
  if (const char *n = getenv("RNHOST_RELOADS")) app->reloads = atoi(n);
  if (const char *r = getenv("RNHOST_READY")) app->ready = r;
  rn_callbacks callbacks{app,     onResize, onWake,  onPointer, onWheel,
                         onText,  onFocus,  onApplied, onClosed, onSubmit};
  // A toolkit may call exit() inside run(), as Rune does when its compositor goes away. Leave
  // before C++ globals are destroyed under the JavaScript thread. A failure status is lost here.
  std::atexit([] {
    fflush(nullptr);
    _exit(1);
  });
  int status = backend.run(&callbacks, width, height,
                           reinterpret_cast<const uint8_t *>(title.data()), title.size());
  if (const char *path = getenv("RNHOST_STATS")) writeStats(path);
  if (app->reloads && app->done < app->reloads) status = 1;
  fflush(nullptr);
  _exit(status);
}
