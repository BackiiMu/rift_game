extends CanvasLayer
## 화면에 붙는 연출: 비, 암전, 검은 띠, 번쩍임, 변이 그림

const SHADER := """
shader_type canvas_item;
uniform sampler2D wounded : filter_linear;
uniform sampler2D black : filter_linear;
uniform float ms = 0.0;
uniform float first = 0.0;
uniform float second = 0.0;
uniform float flash = 0.0;
const vec2 SIZE = vec2(1672.0, 941.0);

bool reached(vec2 px, float progress) {
	if (progress <= 0.0) return false;
	if (progress >= 1.0) return true;
	float edge = SIZE.y + 90.0 - progress * (SIZE.y + 180.0);
	float tremor = 12.0 * sin(px.x * 0.031 + ms * 0.0023) + 6.0 * sin(px.x * 0.097 - ms * 0.0031);
	float bias = px.x < SIZE.x * 0.48 ? -10.0 : 16.0;
	return px.y > edge + tremor + bias;
}

void fragment() {
	float alpha = COLOR.a;
	float amplitude = 1.2 + 3.6 * sin(PI * smoothstep(0.0, 1.0, ms / 8700.0));
	vec2 shake = amplitude * vec2(sin(ms * 0.041) * 0.63 + sin(ms * 0.093) * 0.37, sin(ms * 0.052) * 0.48 + sin(ms * 0.117) * 0.24);
	float zoom = 1.013 * (1.0 + 0.002 * sin(ms * 0.0038));
	vec2 uv = (UV - 0.5 - shake / SIZE) / zoom + 0.5;
	vec2 px = uv * SIZE;
	vec3 color = texture(TEXTURE, uv).rgb;
	if (reached(px, first)) color = texture(wounded, uv).rgb;
	if (reached(px, second)) color = texture(black, uv).rgb;
	if (mod(floor(UV.y * 941.0), 4.0) == 3.0) color += vec3(0.52, 0.5, 0.55) * 0.05;
	COLOR = vec4(mix(color, vec3(0.09, 0.063, 0.094), flash), alpha);
}
"""

var view: Node
var rain := false
var tint := Color(0, 0, 0, 0) # 화면 전체를 덮는 색
var bar := 0.0 # 위아래 검은 띠 (그림 좌표)
var _rain := Node2D.new()
var _picture := TextureRect.new()
var _material := ShaderMaterial.new()
var _front := Node2D.new()
var _time := 0.0

func _ready() -> void:
	_rain.draw.connect(_draw_rain)
	add_child(_rain)
	var shader := Shader.new()
	shader.code = SHADER
	_material.shader = shader
	_material.set_shader_parameter("wounded", SceneArt.tex("pro_trans1"))
	_material.set_shader_parameter("black", SceneArt.tex("pro_trans2"))
	_picture.texture = SceneArt.tex("pro_trans0")
	_picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_picture.size = Vector2(480, 270)
	_picture.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	_picture.material = _material
	_picture.visible = false
	_front.draw.connect(_draw_front)
	add_child(_front)
	add_child(_picture) # 변이 그림은 암전보다 위에 그린다

## alpha가 0이면 감춘다. time은 변이가 시작된 뒤 흐른 시간(초).
func mutation(time: float, alpha: float) -> void:
	_picture.visible = alpha > 0.0
	if not _picture.visible:
		return
	_picture.modulate.a = alpha
	var ms := time * 1000.0
	_material.set_shader_parameter("ms", ms)
	_material.set_shader_parameter("first", smoothstep(0.0, 1.0, (ms - 850.0) / 4300.0))
	_material.set_shader_parameter("second", smoothstep(0.0, 1.0, (ms - 4400.0) / 3650.0))
	_material.set_shader_parameter("flash", maxf(0.0, 0.28 * (1.0 - absf(ms - 890.0) / 230.0)))

func _process(delta: float) -> void:
	_time += delta
	_rain.queue_redraw()
	_front.queue_redraw()

func _draw_rain() -> void:
	if not rain:
		return
	_rain.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE * SceneArt.S)
	var w := SceneArt.VIEW.x
	var h := SceneArt.VIEW.y
	var cam: float = view.cam_left / SceneArt.S
	var k := 0
	for p: Array in [[230, 260.0, 7.0, 0.22], [150, 360.0, 11.0, 0.34], [50, 520.0, 18.0, 0.5]]:
		for i: int in p[0]:
			var y := fposmod(SceneArt.rnd(i + k * 999) * (h + 40) + _time * p[1], h + 40) - 30
			var x := fposmod(SceneArt.rnd(i * 3 + k * 77) * (w + 80) - y * 0.06 - cam * (0.3 + k * 0.35), w + 80) - 40
			_rain.draw_rect(Rect2(roundf(x), roundf(y), 1, p[2]), Color(0.67, 0.67, 0.77, p[3]))
		k += 1
	for i in 60:
		var beat := _time * 2.2 + SceneArt.rnd(i)
		var p := fposmod(beat, 1.0)
		if p > 0.3:
			continue
		var x := SceneArt.rnd(i * 13 + floorf(beat)) * w
		var y := 395.0 + SceneArt.rnd(i * 29 + floorf(beat)) * 70.0
		var d := 1.0 + roundf(p * 9.0)
		_rain.draw_rect(Rect2(roundf(x - d), roundf(y - p * 6), 1, 1), Color(0.75, 0.75, 0.84, 0.45))
		_rain.draw_rect(Rect2(roundf(x + d), roundf(y - p * 6), 1, 1), Color(0.75, 0.75, 0.84, 0.45))

func _draw_front() -> void:
	if tint.a > 0.0:
		_front.draw_rect(Rect2(0, 0, 480, 270), tint)
	if bar > 0.0:
		var h := roundf(bar * SceneArt.S)
		_front.draw_rect(Rect2(0, 0, 480, h), Color.BLACK)
		_front.draw_rect(Rect2(0, 270 - h, 480, h), Color.BLACK)
