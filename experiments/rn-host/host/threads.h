// The JavaScript thread (a task queue with timers) and the drawing thread's queue.
#pragma once

#include "backend.h"

#include <cxxreact/MessageQueueThread.h>
#include <react/runtime/PlatformTimerRegistry.h>
#include <react/runtime/TimerManager.h>

#include <chrono>
#include <condition_variable>
#include <deque>
#include <functional>
#include <future>
#include <map>
#include <memory>
#include <mutex>
#include <thread>

namespace rnhost {

using Task = std::function<void()>;

// Tasks for the drawing thread, run when the library calls back `wake`.
class MainQueue {
 public:
  void post(Task task) {
    bool first;
    {
      std::lock_guard lock(mutex_);
      first = tasks_.empty();
      tasks_.push_back(std::move(task));
    }
    if (first) wake_();
  }
  void drain() {
    std::deque<Task> tasks;
    {
      std::lock_guard lock(mutex_);
      tasks.swap(tasks_);
    }
    for (auto &task : tasks) task();
  }
  void setWake(void (*wake)()) { wake_ = wake; }

 private:
  std::mutex mutex_;
  std::deque<Task> tasks_;
  void (*wake_)() = nullptr;
};

class JsThread : public facebook::react::MessageQueueThread {
  using Clock = std::chrono::steady_clock;

 public:
  JsThread() : thread_([this] { run(); }) {}
  ~JsThread() override { quitSynchronous(); }

  void runOnQueue(Task &&task) override {
    std::lock_guard lock(mutex_);
    if (quit_) return;
    tasks_.push_back(std::move(task));
    cv_.notify_one();
  }
  void runOnQueueSync(Task &&task) override {
    if (std::this_thread::get_id() == thread_.get_id()) return task();
    auto done = std::make_shared<std::promise<void>>();
    auto future = done->get_future();
    // Released when the task runs, or when it is dropped unrun.
    auto guard = std::shared_ptr<void>(nullptr, [done](void *) { done->set_value(); });
    done.reset();
    runOnQueue([guard = std::move(guard), task = std::move(task)] { task(); });
    future.wait();
  }
  void quitSynchronous() override {
    {
      std::lock_guard lock(mutex_);
      quit_ = true;
      cv_.notify_one();
    }
    if (thread_.joinable() && std::this_thread::get_id() != thread_.get_id()) thread_.join();
  }

  void setTimer(uint32_t id, double ms, bool repeats, std::function<void()> fire) {
    std::lock_guard lock(mutex_);
    auto interval = std::chrono::microseconds(static_cast<int64_t>(std::max(ms, 0.0) * 1000));
    timers_[id] = {Clock::now() + interval, interval, repeats, std::move(fire)};
    cv_.notify_one();
  }
  void clearTimer(uint32_t id) {
    std::lock_guard lock(mutex_);
    timers_.erase(id);
  }

 private:
  struct Timer {
    Clock::time_point due;
    std::chrono::microseconds interval;
    bool repeats;
    std::function<void()> fire;
  };

  void run() {
    std::unique_lock lock(mutex_);
    while (!quit_) {
      auto next = Clock::time_point::max();
      uint32_t due = 0;
      for (auto &[id, timer] : timers_) {
        if (timer.due < next) next = timer.due, due = id;
      }
      if (next <= Clock::now()) {
        auto fire = timers_[due].fire;
        if (timers_[due].repeats) {
          timers_[due].due = Clock::now() + timers_[due].interval;
        } else {
          timers_.erase(due);
        }
        lock.unlock();
        fire();
        lock.lock();
      } else if (!tasks_.empty()) {
        Task task = std::move(tasks_.front());
        tasks_.pop_front();
        lock.unlock();
        task();
        task = nullptr;
        lock.lock();
      } else if (next == Clock::time_point::max()) {
        cv_.wait(lock);
      } else {
        cv_.wait_until(lock, next);
      }
    }
    std::deque<Task> dropped;
    dropped.swap(tasks_);
    lock.unlock();
  }

  std::mutex mutex_;
  std::condition_variable cv_;
  std::deque<Task> tasks_;
  std::map<uint32_t, Timer> timers_;
  bool quit_ = false;
  std::thread thread_;
};

// React Native's timers, run on the JavaScript thread.
class Timers : public facebook::react::PlatformTimerRegistry {
 public:
  explicit Timers(std::weak_ptr<JsThread> thread) : thread_(std::move(thread)) {}
  void setManager(std::weak_ptr<facebook::react::TimerManager> manager) { manager_ = manager; }
  void createTimer(uint32_t id, double ms) override { set(id, ms, false); }
  void createRecurringTimer(uint32_t id, double ms) override { set(id, ms, true); }
  void deleteTimer(uint32_t id) override {
    if (auto thread = thread_.lock()) thread->clearTimer(id);
  }
  void quit() override {}

 private:
  void set(uint32_t id, double ms, bool repeats) {
    if (auto thread = thread_.lock()) {
      thread->setTimer(id, ms, repeats, [manager = manager_, id] {
        if (auto strong = manager.lock()) strong->callTimer(id);
      });
    }
  }
  std::weak_ptr<JsThread> thread_;
  std::weak_ptr<facebook::react::TimerManager> manager_;
};

}  // namespace rnhost
