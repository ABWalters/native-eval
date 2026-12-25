# The React Native host and the null library. React Native's C++ core and Hermes are built from
# the npm package in node_modules. The CMake files under cmake/ are react-native-gtk's (MIT, see
# NOTICE), with the GTK parts removed.
cmake_minimum_required(VERSION 3.25)
project(rnhost LANGUAGES C CXX)

if(NOT CMAKE_CXX_COMPILER_ID MATCHES "Clang")
  message(FATAL_ERROR "Build with Clang: React Native does not compile with GCC.")
endif()

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
add_compile_options("SHELL:$<$<COMPILE_LANGUAGE:CXX>:-include cstdint>")

set(REACT_NATIVE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/node_modules/react-native")
set(REACT_COMMON_DIR "${REACT_NATIVE_DIR}/ReactCommon")
set(REACT_ANDROID_DIR "${REACT_NATIVE_DIR}/ReactAndroid")

find_package(PkgConfig REQUIRED)
find_package(Threads REQUIRED)
list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake")
include(Dependencies)
include(ReactNative)

add_executable(rnhost
  host/main.cpp host/runtime.cpp host/mounting.cpp host/input.cpp host/text.cpp host/modules.cpp)
target_link_libraries(rnhost PRIVATE ${RN_LIBRARIES} Threads::Threads ${CMAKE_DL_LIBS} atomic)
target_compile_options(rnhost PRIVATE -Wall -Wno-unused-parameter -fexceptions -frtti)

add_library(rn_null SHARED null/null.cpp)
