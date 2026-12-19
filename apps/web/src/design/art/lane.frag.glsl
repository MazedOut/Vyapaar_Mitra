#version 300 es
precision highp float;
uniform sampler2D painting;
uniform vec2 crop;
uniform vec2 stepOffset;
uniform float phase;
in vec2 uv;
out vec4 color;

// All three illustrations share these coordinates. Work in painting pixels
// so a portrait crop sees the same depth and rooflines as a wide viewport.
const vec2 size = vec2(1344., 756.);
const vec2 eye = vec2(730., 546.);

vec3 paint(vec2 p) {
  return textureLod(painting, p / size, 0.).rgb;
}

// Ground-plane intersection at a 1.6 m eye height and ~57 degree vertical FOV.
// Reuse the unobstructed strip of stones. Overlap its ends in world space.
vec3 paving(vec2 ray) {
  float z = 1110. / ray.y;
  float distance = z + phase * 15.;
  float tile = 5.62 + mod(distance - 5.62, 3.);
  vec2 across = vec2(ray.x / ray.y * (ray.x < 0. ? .53 : .61), 1.) * 1110.;
  // Slightly different offsets along the same row break up the repeated paving.
  across.x += 54. * sin(distance * 6.2831853 / 15.);
  vec3 stones = paint(eye + across / tile);
  if (tile < 6.14) {
    stones = mix(paint(eye + across / (tile + 3.)), stones, smoothstep(5.62, 6.14, tile));
  }
  return stones;
}

// Continue the cropped upper stories behind the trees using the carved
// balconies in this same painting. Follow the slope of each side's eaves.
vec4 facade(vec2 src, bool left, float lod) {
  float x = src.x;
  float base = left ? 760. - x * .262 : 638. + (x - 932.) * .26;
  if (left) base += 22. * smoothstep(300., 342., x) * (1. - smoothstep(427., 460., x));
  float roof = left ? (x - 476.) * 1.44 : min((1097. - x) * 1.04 + 27., 158.);
  vec3 wall = textureLod(painting, src / size, lod).rgb;
  if (src.y < 62.) {
    float canopy = 12. + 8.*sin(x * .06) + 5.*sin(x * .19) + 3.*sin(x * .58);
    float mask = smoothstep(canopy - 28., canopy + 2., src.y);
    vec2 attic = left ? vec2(438. + x * .31, 248. + src.y * .34)
                      : vec2(1087. + (x - 1344.) * .45, 170. + src.y * .45);
    float eaves = left ? (attic.x - 476.) * 1.44 : (1097. - attic.x) * 1.04 + 27.;
    float corner = left ? smoothstep(305., 398., x) : 1. - smoothstep(1060., 1150., x);
    mask = max(mask, corner * smoothstep(-3., 1., src.y));
    wall = mix(paint(attic), wall, mask);
    roof = mix(src.y - (attic.y - max(eaves, 4.)) / (left ? .34 : .45), roof, corner);
  }
  float top = smoothstep(roof - 1., roof + 2., src.y);
  float bottom = 1. - smoothstep(base - 4., base + 4., src.y);
  // Recess the join in the shaded doorpost and tree at each end of the block.
  wall *= .8 + .2 * smoothstep(0., 4., left ? 518. - x : x - 865.);
  wall *= .72 + .28 * smoothstep(0., 25., left ? x : size.x - x);
  return vec4(wall, top * bottom);
}

void main() {
  vec2 p = (uv - .5) * crop + .5 * size + stepOffset;
  vec2 ray = p - eye;
  bool left = ray.x < 0.;
  float r = abs(ray.x) / (left ? eye.x : size.x - eye.x);
  float slope = ray.y / max(r, .001);
  vec3 scene = paint(p);
  if (ray.y > 10. && slope > 100.) {
    float road = smoothstep(100., 170., slope) * smoothstep(10., 65., ray.y);
    scene = mix(scene, paving(ray), road);
  }

  if (r > .14 && slope < 440.) {
    // Compress inverse depth for the painted side walls to limit foreshortening.
    // Translate in depth, wrapping at the posts at x=518 and x=865, then
    // project back into the source. Each column travels at a different rate.
    float span = left ? 730. / 212. : 614. / 135.;
    float block = pow(span, .24) - 1.;
    float z = (pow(r, -.24) - 1.) / block;
    float depth = pow(1. + fract(z + phase) * block, 1. / .24);
    float scale = 1. / (r * depth);
    vec4 shop = facade(eye + ray * scale, left, max(0., log2(scale)));

    // Hold the distant lane and skyline still. Fill exposed sky only above
    // the flat roofs, keeping the original atmospheric colour in every mood.
    float reach = clamp((p.y - 500.) / 72., 0., 1.);
    float edge = left ? smoothstep(.145 + .12*reach, .215 + .094*reach, r)
                      : smoothstep(.173, .218, r);
    if (left) {
      // Keep the painted bicycle with its shop as it clears the near edge.
      float far = floor(z + phase) - phase;
      float lower = smoothstep(519., 558., p.y);
      edge *= 1. - lower * smoothstep(.17, .26, far);
    }
    float limit = left ? 624. : 842.;
    float delta = (left ? -1. : 1.) * (p.x - limit);
    float skyline = left ? 278. : 158.;
    if (delta > 0. && p.y < skyline && (edge < 1. || shop.a < 1.)) {
      float skyX = limit + (left ? 1. : -1.) * delta * .52;
      vec3 sky = mix(paint(vec2(skyX, p.y)), paint(vec2(705. + 64.*sin(delta * .008), p.y * .54)),
                     smoothstep(10., 94., delta));
      float clearSky = smoothstep(0., left ? 6. : 29., delta) * (1. - smoothstep(skyline-3., skyline, p.y));
      scene = mix(scene, sky, clearSky);
      edge = mix(edge, smoothstep(.169, .178, r), clearSky);
    }
    float haze = (1. - smoothstep(.15, .50, r)) * .46;
    shop.rgb = mix(shop.rgb, paint(vec2(739., 516.)), haze);
    scene = mix(scene, shop.rgb, edge * shop.a);
  }
  color = vec4(scene, 1.);
}
