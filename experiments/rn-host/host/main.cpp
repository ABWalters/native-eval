// usage: rnhost <librn_*.so> <bundle> [--size WxH] [--title T]
// Environment: RNHOST_RELOADS=n reloads the app n times once it shows RNHOST_READY, then quits.
// RNHOST_STATS=file writes the timings there on exit.
#include "runtime.h"

#include <dlfcn.h>
#include <unistd.h>

#include <cstring>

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

// Every callback ends here: the queued work runs, which includes sending events.
void settle(App &app) { mainQueue.drain(); }

void onResize(void *ctx, int32_t width, int32_t height, float scale) {
  auto &app = *static_cast<App *>(ctx);
  if (app.runtime) return;
  app.screen = {static_cast<float>(width) / RN_UNIT, static_cast<float>(height) / RN_UNIT, scale};
  app.runtime = std::make_unique<Runtime>(app.bundle, app.screen, app.mounting);
  app.runtime->start();
  settle(app);
}

void onWake(void *ctx) {
  auto &app = *static_cast<App *>(ctx);
  settle(app);
  checkReload(app);
}

float points(int32_t v) { return static_cast<float>(v) / RN_UNIT; }

void onPointer(void *ctx, int32_t phase, int32_t tag, int32_t x, int32_t y) {
  auto &app = *static_cast<App *>(ctx);
  app.mounting.pointer(phase, tag, points(x), points(y));
  settle(app);
}
void onWheel(void *ctx, int32_t x, int32_t y, int32_t dx, int32_t dy) {
  auto &app = *static_cast<App *>(ctx);
  auto start = nowNs();
  app.mounting.wheel(points(x), points(y), points(dx), points(dy));
  stats.applyNs += nowNs() - start;
  settle(app);
}
void onText(void *ctx, int32_t tag, const uint8_t *utf8, uint32_t len) {
  auto &app = *static_cast<App *>(ctx);
  app.mounting.text(tag, std::string(reinterpret_cast<const char *>(utf8), len));
  settle(app);
}
void onFocus(void *ctx, int32_t tag, int32_t focused) {
  auto &app = *static_cast<App *>(ctx);
  app.mounting.focus(tag, focused != 0);
  settle(app);
}
void onFrame(void *, int64_t ns) {
  stats.drawNs += ns;
  stats.frames++;
}
void onClosed(void *) { backend.quit(); }

template <typename T>
void load(void *library, T &target, const char *name) {
  target = reinterpret_cast<T>(dlsym(library, name));
  if (!target) {
    fprintf(stderr, "missing %s\n", name);
    exit(2);
  }
}

void writeStats(const char *path) {
  FILE *file = fopen(path, "w");
  if (!file) return;
  fprintf(file,
          "{\"apply_ns\": %lu, \"measure_ns\": %lu, \"draw_ns\": %lu, \"applies\": %lu, "
          "\"measures\": %lu, \"frames\": %lu}\n",
          stats.applyNs.load(), stats.measureNs.load(), stats.drawNs.load(), stats.applies.load(),
          stats.measures.load(), stats.frames.load());
  fclose(file);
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
                         onText,  onFocus,  onFrame, onClosed};
  int status = backend.run(&callbacks, width, height,
                           reinterpret_cast<const uint8_t *>(title.data()), title.size());
  if (const char *path = getenv("RNHOST_STATS")) writeStats(path);
  if (app->reloads && app->done < app->reloads) status = 1;
  fflush(nullptr);
  _exit(status);
}
