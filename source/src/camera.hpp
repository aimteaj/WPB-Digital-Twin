#pragma once
#include <simd/simd.h>
#include <cmath>
#include <algorithm>
using V = simd_float3;
using F4 = simd_float4;
using std::cos;
using std::sin;
constexpr float rad = M_PI / 180.0;
struct Camera {
    V position;
    float yaw, pitch, roll, fov;
    V forward() const {
        float a = yaw * rad, b = pitch * rad;
        return {sin(a) * cos(b), sin(b), -cos(a) * cos(b)};
    }
    V right() const {
        V r = simd_normalize(simd_cross(forward(), V{0, 1, 0}));
        return r * cos(roll * rad) + simd_cross(r, forward()) * sin(roll * rad);
    }
    V up() const { return simd_cross(right(), forward()); }
};
struct Key {
    float time;
    Camera cam;
};
// Absolute metre positions and unwrapped yaw measured clockwise from north.
static const Key flight[] = {
    {-4, {{1500,290,1350},-53,-10,0,65}},
    {0, {{1050,235,1010},-56,-10,0,65}},
    {6, {{720,185,555},-65,-8,0,62}},
    {12, {{550,145,30},-90,-7,0,60}},
    {18, {{380,165,-510},-122,-9,0,62}},
    {24, {{-150,213,-1100},-159,-12,0,65}},
    {30, {{-990,238,-1010},-205,-13,0,68}},
    {36, {{-1650,315,-285},-250,-13,0,68}},
    {40, {{-1830,385,365},-284,-12,0,70}},
    {44, {{-1690,420,910},-305,-13,0,70}}};
static float smooth(float x) {
    x = std::clamp(x, 0.f, 1.f);
    return x * x * (3 - 2 * x);
}
static Camera pathAt(float t) {
    t = std::clamp(t, 0.f, 40.f);
    int i = 1;
    while (flight[i + 1].time < t)
        ++i;
    const auto &a = flight[i - 1];
    const auto &b = flight[i];
    const auto &c = flight[i + 1];
    const auto &d = flight[i + 2];
    float duration = c.time - b.time, u = (t - b.time) / duration;
    auto cubic = [&](auto v0, auto v1, auto v2, auto v3) {
        auto m1 = (v2 - v0) * (duration / (c.time - a.time));
        auto m2 = (v3 - v1) * (duration / (d.time - b.time));
        return v1 + (m1 + ((v2 - v1) * 3.f - m1 * 2.f - m2 + ((v1 - v2) * 2.f + m1 + m2) * u) * u) * u;
    };
#define BLEND(attr) cubic(a.cam.attr, b.cam.attr, c.cam.attr, d.cam.attr)
    Camera p = {BLEND(position), BLEND(yaw), BLEND(pitch), BLEND(roll), BLEND(fov)};
#undef BLEND
    p.pitch += .022f * sin(3.43f * t) + .003f * sin(48.8f * t);
    p.roll += .038f * sin(2.21f * t) + .006f * sin(37.5f * t);
    return p;
}
constexpr float holdTime = 18.f;
static Camera revealAt(float t) {
    float k = smooth((t - 45.f) / 10.f);
    Camera cam = pathAt(holdTime);
    V pivot = {145, 52, -190};
    V delta = cam.position - pivot;
    float angle = -1.38f * k;
    V orbital = {delta.x * cos(angle) - delta.z * sin(angle), delta.y,
                 delta.x * sin(angle) + delta.z * cos(angle)};
    cam.position = pivot + orbital * (1.f + .58f * k) + V{0, 152 * k, 0};
    cam.yaw += angle / rad + 3.f * k;
    cam.pitch -= 13.f * k;
    cam.roll += 2.f * sin(k * float(M_PI));
    cam.fov -= 7.f * k;
    return cam;
}

// Recompose the continuous move for a 4:5 sensor. Keep the towers, water and
// foreground visible together, opening up the view through the waterfront.
static void framePortrait(Camera &cam, float t, float orbitTime) {
    float quay = smooth((t - 11.f) / 6.f) * (1.f - smooth((t - 20.f) / 5.f));
    float turn = smooth((t - 23.f) / 6.f);
    float end = smooth((t - 31.5f) / 6.f);
    float orbit = smooth((orbitTime - 45.f) / 10.f);
    float scale = .64f + .055f * quay - .045f * turn;
    cam.fov = 2.f * std::atan(std::tan(.5f * cam.fov * rad) * scale) / rad;
    cam.yaw += -2.f * (1.f - smooth(t / 6.f)) - 3.f * quay
               - 8.f * turn * (1.f - smooth((t - 29.f) / 3.f)) - 10.f * end + 14.f * orbit;
    cam.pitch += 2.f * quay - 2.f * turn - 2.f * orbit;
}

// Four 4:3 architectural studies. Each view has an independent lighting blend.
// The camera targets are in the same metre grid as the main flight.
struct Study {
    Camera camera;
    float night;
};
static const Study civic[] = {
    {{{920, 160, 780}, -60.f, -10.f, 0, 70.f}, .62f},
    {{{-460, 139, 1536}, 29.f, -5.4f, 0, 47.f}, .07f},
    {{{-461, 83, 1630}, 26.f, -3.f, 0, 66.f}, .43f},
    {{{-467, 27, 1403}, 118.f, 23.f, 0, 100.f}, .14f},
};
