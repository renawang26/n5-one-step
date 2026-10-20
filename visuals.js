/* Precise, bilingual lesson diagrams. No network, event delegation or saved state. */
(function (root) {
  'use strict';

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function helpers(options) {
    options = options || {};
    var lang = options.lang === 'en' || options.lang === 'zh' ? options.lang : 'both';
    var E = typeof options.esc === 'function' ? options.esc : escapeHTML;
    var B = typeof options.bi === 'function' ? options.bi : function (pair) {
      if (lang === 'en') return '<span lang="en">' + E(pair.en) + '</span>';
      if (lang === 'zh') return '<span lang="zh-CN">' + E(pair.zh) + '</span>';
      return '<span class="bi"><span class="en" lang="en">' + E(pair.en) + '</span><span class="zh" lang="zh-CN">' + E(pair.zh) + '</span></span>';
    };
    var L = typeof options.label === 'function' ? options.label : function (en, zh) {
      return B({ en: en, zh: zh });
    };
    return {
      E: E, B: B, L: L, lang: lang,
      T: function (en, zh) { return lang === 'en' ? en : lang === 'zh' ? zh : en + ' / ' + zh; },
      C: function (code) { return '<code>' + E(code) + '</code>'; }
    };
  }

  function figure(h, id, title, scene, caption) {
    return '<figure class="nv-figure nv-' + h.E(id) + '" aria-labelledby="nv-' + h.E(id) + '-title" aria-describedby="nv-' + h.E(id) + '-caption">' +
      '<h3 class="nv-title" id="nv-' + h.E(id) + '-title">' + h.B(title) + '</h3>' +
      '<div class="nv-scene">' + scene + '</div>' +
      '<figcaption class="nv-caption" id="nv-' + h.E(id) + '-caption">' + h.B(caption) + '</figcaption></figure>';
  }

  function arrow() {
    return '<span class="nv-flow-arrow" aria-hidden="true"><svg viewBox="0 0 28 28" aria-hidden="true" focusable="false"><path d="M4 14h19M16 7l7 7-7 7"/></svg></span>';
  }

  function reveal(h, en, zh, body) {
    return '<details class="nv-details"><summary>' + h.L(en, zh) + '</summary><div class="nv-reveal">' + body + '</div></details>';
  }

  function node(h, title, code, note, extraClass) {
    return '<div class="nv-node ' + (extraClass || '') + '"><strong class="nv-node-title">' + h.B(title) + '</strong>' +
      '<div class="nv-node-code">' + h.C(code) + '</div>' +
      (note ? '<p class="nv-node-note">' + h.B(note) + '</p>' : '') + '</div>';
  }

  function ipo(h) {
    var scene = '<div class="nv-flow">' +
      node(h, { en: 'Input', zh: '输入' }, 'hours = 3', { en: 'The user enters 3.', zh: '用户输入 3。' }) + arrow() +
      node(h, { en: 'Process', zh: '处理' }, '3 × 4 = 12', { en: 'Use the fixed £4 hourly price.', zh: '使用固定的每小时 £4 价格。' }) + arrow() +
      node(h, { en: 'Output', zh: '输出' }, '12', { en: 'print(cost) displays the result.', zh: 'print(cost) 显示结果。' }, 'nv-node-active') + '</div>';
    scene += reveal(h, 'Where does the 4 come from?', '4 从哪里来？', '<p>' + h.L('The program already contains 4. In this example the user supplies the hours, not the hourly price.', '程序中已写好 4。本例中用户提供小时数，每小时价格由代码提供。') + '</p>');
    return figure(h, 'sdd-ipo', { en: 'Follow the data', zh: '跟着数据走' }, scene, {
      en: 'Entering 3 supplies the input. Multiplying by 4 produces cost = 12. Printing cost supplies the final numeric output.',
      zh: '输入 3 提供数据；乘以 4 得到 cost = 12；打印 cost 后，最终数字输出为 12。'
    });
  }

  function assignment(h) {
    var scene = '<p class="nv-code-line">' + h.C('points = points + 3') + '</p><div class="nv-flow">' +
      node(h, { en: '1 · Read the old value', zh: '1 · 读取旧值' }, 'points → 4') + arrow() +
      node(h, { en: '2 · Work out the right side', zh: '2 · 计算右侧表达式' }, '4 + 3 → 7') + arrow() +
      node(h, { en: '3 · Store the result', zh: '3 · 存储计算结果' }, 'points → 7', null, 'nv-node-active') + '</div>';
    scene += '<div class="nv-result"><span>' + h.L('The final message', '最后的信息') + '</span>' + h.C('Points: 7') + '</div>';
    scene += reveal(h, 'Does = mean these sides stay equal?', '= 表示两边永远相等吗？', '<p>' + h.L('No. This assignment reads the current 4, calculates 7, and replaces the stored value. Python uses == to test equality.', '不是。这次赋值读取当前的 4，算出 7，再替换存储值。Python 用 == 判断是否相等。') + '</p>');
    return figure(h, 'sdd-assignment', { en: 'Calculate first, then replace', zh: '先计算，再替换' }, scene, {
      en: 'The same variable has value 4 before the update and 7 after it. str(points) later supplies the text "7" for the message.',
      zh: '同一个变量在更新前为 4，更新后为 7。之后，str(points) 为信息拼接提供文本 "7"。'
    });
  }

  function selection(h) {
    var scene = '<div class="nv-decision"><span>' + h.L('Current input', '当前输入') + '</span>' + h.C('temperature = 19') +
      '<strong>' + h.C('19 < 18 ?') + '</strong></div>' +
      '<svg class="nv-branch-lines" viewBox="0 0 600 58" aria-hidden="true" focusable="false"><defs><marker id="nv-selection-muted" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#8b9b90"/></marker><marker id="nv-selection-active" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#176b5a"/></marker></defs><path d="M300 0V16H150V48" fill="none" stroke="#8b9b90" stroke-width="2" marker-end="url(#nv-selection-muted)"/><path d="M300 0V16H450V48" fill="none" stroke="#176b5a" stroke-width="3" marker-end="url(#nv-selection-active)"/></svg>' +
      '<div class="nv-branches"><div class="nv-branch"><span class="nv-tag">' + h.L('True · skipped here', '真 · 本次跳过') + '</span>' + h.C('Heating on') + '</div>' +
      '<div class="nv-branch nv-node-active"><span class="nv-tag">' + h.L('False · this branch runs', '假 · 执行此分支') + '</span>' + h.C('Heating off') + '</div></div>';
    scene += reveal(h, 'Predict the result at exactly 18', '预测恰好为 18 时的结果', '<p>' + h.L('18 < 18 is False too, so the program prints Heating off. The comparison excludes equality.', '18 < 18 也为 False，因此打印 Heating off。这个比较不包含相等的情况。') + '</p>');
    return figure(h, 'sdd-selection', { en: 'One condition, two possible branches', zh: '一个条件，两条可能的分支' }, scene, {
      en: 'With temperature 19, the test is false. The program skips Heating on and prints Heating off. The green path shows this particular execution.',
      zh: '温度为 19 时条件为假。程序跳过 Heating on，打印 Heating off。绿色路径表示本次执行过程。'
    });
  }

  function arrays(h) {
    var values = [4, 7, 5];
    var scene = '<p class="nv-code-line">' + h.C('scores = [4, 7, 5]') + '</p><div class="nv-array">' + values.map(function (value, index) {
      return '<div class="nv-array-cell"><span>' + h.L('Index ' + index, '索引 ' + index) + '</span><strong>' + value + '</strong></div>';
    }).join('') + '</div><div class="nv-traverse"><span>' + h.L('Visit stored values in order', '按存储顺序访问值') + '</span><span aria-hidden="true">→</span></div>';
    scene += '<div class="nv-result"><span>' + h.L('Printed on separate lines', '分行打印') + '</span><code>4<br>7<br>5</code></div>';
    scene += reveal(h, 'Which value is at index 1?', '索引 1 处是什么值？', '<p>' + h.L('7. Python starts indexing at 0, so index 1 identifies the second element. This loop prints values, not index numbers.', '是 7。Python 索引从 0 开始，所以索引 1 对应第二个元素。这个循环打印值，而非索引编号。') + '</p>');
    return figure(h, 'sdd-arrays', { en: 'A position and the value stored there', zh: '位置，以及该位置存储的值' }, scene, {
      en: 'Index 0 holds 4, index 1 holds 7, and index 2 holds 5. for score in scores visits 4, then 7, then 5; it does not sort them.',
      zh: '索引 0 存储 4，索引 1 存储 7，索引 2 存储 5。for score in scores 依次访问 4、7、5，不会将它们排序。'
    });
  }

  function runningTotal(h) {
    var values = [6, 8, 10], totals = [6, 14, 24];
    var scene = '<div class="nv-start"><span>' + h.L('Initialise once, before the loop', '在循环前只初始化一次') + '</span>' + h.C('total = 0') + '</div><ol class="nv-accum">';
    scene += values.map(function (value, index) {
      return '<li><span class="nv-add-label">' + h.L('Add ' + value, '加上 ' + value) + '</span><div class="nv-bar-track" aria-hidden="true"><div class="nv-sum-bar" style="width:' + (totals[index] / 24 * 100) + '%">' + values.slice(0, index + 1).map(function (part, partIndex) {
        return '<span class="nv-sum-part nv-part-' + partIndex + '" style="flex:' + part + '">' + part + '</span>';
      }).join('') + '</div></div><strong class="nv-total-number">' + totals[index] + '</strong></li>';
    }).join('') + '</ol><p class="nv-equation">' + h.C('0 → 6 → 14 → 24') + '</p>';
    scene += reveal(h, 'After the loop: find the average', '循环结束后：求平均值', '<div class="nv-result"><span>' + h.L('Three scores have been included', '已经计入三个分数') + '</span>' + h.C('24 / 3 = 8.0') + '</div><p>' + h.L('The total is 24. len(scores) is 3. Python’s / produces the displayed 8.0.', '总和为 24，len(scores) 为 3。Python 的 / 运算产生显示结果 8.0。') + '</p>');
    return figure(h, 'sdd-running-total', { en: 'Keep what is already in the total', zh: '保留已经累计的数值' }, scene, {
      en: 'Start at 0 outside the loop. Adding 6 gives 6; adding 8 gives 14; adding 10 gives 24. The segments show each score’s contribution to the total.',
      zh: '在循环外从 0 开始。加 6 得 6，再加 8 得 14，再加 10 得 24。色块表示每个分数对总和的贡献。'
    });
  }

  function rangeStrip(h, minimum, maximum, normal) {
    var cells = [];
    for (var value = minimum - 1; value <= maximum + 1; value++) {
      var valid = value >= minimum && value <= maximum;
      var boundary = value === minimum || value === maximum;
      var category = !valid ? h.T('Outside the range', '超出范围') : boundary ? h.T('Valid boundary', '有效边界') : value === normal ? h.T('Typical valid example', '典型有效值示例') : h.T('Inside the range', '范围内');
      cells.push('<div class="nv-range-cell ' + (!valid ? 'nv-range-out' : 'nv-range-in') + (boundary ? ' nv-range-boundary' : '') + (value === normal ? ' nv-range-normal' : '') + '" aria-label="' + h.E(value + ': ' + category) + '"><code>' + value + '</code><span aria-hidden="true">' + (!valid ? '×' : boundary ? '●' : '✓') + '</span></div>');
    }
    return '<div class="nv-range-strip">' + cells.join('') + '</div><div class="nv-range-legend"><span>' + h.L('× outside', '× 超出范围') + '</span><span>' + h.L('● valid endpoint', '● 有效端点') + '</span><span>' + h.L('✓ valid interior', '✓ 范围内部的有效值') + '</span></div>';
  }

  function validation(h) {
    var scene = '<p class="nv-small-label">' + h.L('Allowed integer range · endpoints included', '允许的整数范围 · 包含两端') + '</p><p class="nv-code-line">' + h.C('1 ≤ rating ≤ 5') + '</p>' + rangeStrip(h, 1, 5, 3);
    scene += '<div class="nv-flow nv-flow-compact">' + node(h, { en: 'First entry', zh: '首次输入' }, '9', { en: 'Outside: Try again', zh: '超出范围：Try again' }, 'nv-node-warn') + arrow() + node(h, { en: 'Replacement entry', zh: '重新输入' }, '3', { en: 'Inside: Accepted', zh: '符合范围：Accepted' }, 'nv-node-active') + '</div>';
    scene += reveal(h, 'Why does the loop use OR?', '为什么循环条件使用 OR？', '<p>' + h.C('rating < 1 or rating > 5') + '</p><p>' + h.L('Either violation is enough to reject the entry: too small OR too large. An integer cannot be below 1 and above 5 at the same time.', '只要违反其中一条就要拒绝：太小，或者太大。一个整数不可能同时小于 1 且大于 5。') + '</p>');
    return figure(h, 'sdd-validation', { en: 'Include the endpoints; retry outside them', zh: '包含两端；超出范围就重试' }, scene, {
      en: 'This strip shows integers around the allowed range 1–5. Both endpoints are accepted. In the actual example 9 is rejected, then 3 is accepted. The code assumes input can be converted with int.',
      zh: '图中列出允许范围 1–5 附近的整数，两个端点都有效。实际示例先拒绝 9，再接受 3。代码假设输入可以用 int 转换。'
    });
  }

  function testData(h) {
    var scene = '<p class="nv-small-label">' + h.L('Allowed ages · endpoints included', '允许的年龄 · 包含两端') + '</p><p class="nv-code-line">' + h.C('12 ≤ age ≤ 16') + '</p>' + rangeStrip(h, 12, 16, 14);
    scene += '<dl class="nv-test-categories"><div><dt>' + h.L('Normal', '正常数据') + '</dt><dd>' + h.C('14') + '</dd></div><div><dt>' + h.L('Extreme', '边界数据') + '</dt><dd>' + h.C('12, 16') + '</dd></div><div><dt>' + h.L('Exceptional', '异常数据') + '</dt><dd>' + h.C('11, 17') + '</dd></div></dl>';
    scene += reveal(h, 'What should the age 11 test print?', '用年龄 11 测试，应打印什么？', '<p>' + h.C('11 >= 12 and 11 <= 16') + '</p><p>' + h.L('False. The first comparison fails, so the combined AND condition is false.', 'False。第一个比较不成立，所以整个 AND 条件为假。') + '</p>');
    return figure(h, 'sdd-test-data', { en: 'Test the middle, the limits and outside', zh: '测试中间值、端点值与超界值' }, scene, {
      en: 'For an inclusive 12–16 rule, 14 is a normal test. 12 and 16 are valid extreme tests. 11 and 17 are invalid exceptional tests. Here “extreme” still means valid.',
      zh: '对于包含两端的 12–16 规则，14 是正常测试值；12、16 是有效的边界测试值；11、17 是无效的异常测试值。这里的 extreme 仍属于有效值。'
    });
  }

  function binary(h) {
    var weights = [128, 64, 32, 16, 8, 4, 2, 1], bits = [0, 0, 1, 0, 1, 1, 0, 0];
    var scene = '<p class="nv-small-label">' + h.L('Place value above · binary digit below', '上方是位权 · 下方是二进制数字') + '</p><div class="nv-bit-strip">' + weights.map(function (weight, index) {
      return '<div class="nv-bit ' + (bits[index] ? 'nv-bit-on' : '') + '"><span class="nv-weight">' + weight + '</span><strong>' + bits[index] + '</strong></div>';
    }).join('') + '</div><div class="nv-result"><span>' + h.L('Add only the places containing 1', '只累加数字为 1 的位权') + '</span>' + h.C('32 + 8 + 4 = 44') + '</div>';
    scene += reveal(h, 'Why is the 16 place not added?', '为什么不加上 16 这一位？', '<p>' + h.L('Its digit is 0, so its contribution is 0 × 16 = 0. The 1s keep their place values; the 0s contribute nothing.', '这一位为 0，因此贡献为 0 × 16 = 0。为 1 的位计入对应位权；为 0 的位贡献为零。') + '</p>');
    return figure(h, 'sys-binary', { en: 'Each 1 contributes its place value', zh: '每个 1 都贡献对应的位权' }, scene, {
      en: 'Reading left to right, 00101100 uses the 32, 8 and 4 places. Their sum is 44. The leftmost place in this eight-bit example is 128.',
      zh: '从左到右，00101100 使用了 32、8、4 这三个位权，相加得到 44。这个八位示例的最左位位权为 128。'
    });
  }

  function bitmapSample() {
    var cells = '';
    for (var row = 0; row < 4; row++) {
      for (var col = 0; col < 6; col++) {
        var blue = row > 0 && row < 3 && col > 0 && col < 5;
        cells += '<rect x="' + (col * 40) + '" y="' + (row * 40) + '" width="40" height="40" fill="' + (blue ? 'blue' : '#fff') + '" stroke="#819184" stroke-width="1"/>';
      }
    }
    return '<svg class="nv-picture" viewBox="-1 -1 242 162" aria-hidden="true" focusable="false">' + cells + '</svg>';
  }

  function bitmap(h) {
    var scene = '<div class="nv-comparison"><div class="nv-picture-card"><h4>' + h.L('Bitmap · pixel colours', '位图 · 像素颜色') + '</h4>' + bitmapSample() + '<p>' + h.L('Magnified 6 × 4 sample: a colour value for every grid position.', '放大的 6 × 4 示意样本：每个网格位置都有颜色值。') + '</p></div>' +
      '<div class="nv-picture-card"><h4>' + h.L('Vector · an object description', '矢量图 · 对象描述') + '</h4><svg class="nv-picture" viewBox="-1 -1 242 162" aria-hidden="true" focusable="false"><rect x="0" y="0" width="240" height="160" fill="white"/><rect x="40" y="40" width="160" height="80" fill="blue" stroke="black" stroke-width="2"/></svg><p>' + h.L('Describe the rectangle, its position, fill and outline.', '描述矩形、位置、填充色与轮廓。') + '</p></div></div>';
    scene += '<div class="nv-result"><span>' + h.L('The lesson’s full bitmap', '本课示例的完整位图') + '</span>' + h.C('200 × 100 = 20,000') + '<span>' + h.L('pixels', '个像素') + '</span></div>';
    return figure(h, 'sys-bitmap', { en: 'Similar appearance, different stored descriptions', zh: '外观相似，存储描述不同' }, scene, {
      en: 'The left illustration shows 24 enlarged pixels, not all 20,000 pixels in the lesson example. A bitmap stores pixel colours in grid order; a vector stores objects and attributes. Both are finally displayed using screen pixels.',
      zh: '左图只放大显示 24 个示意像素，并非课例的全部 20,000 个像素。位图按网格顺序存储像素颜色；矢量图存储对象和属性。二者最终都由屏幕像素显示。'
    });
  }

  function vector(h) {
    var scene = '<div class="nv-vector-layout"><div class="nv-coordinate-frame"><svg viewBox="0 0 240 180" class="nv-coordinate-picture" aria-hidden="true" focusable="false"><defs><marker id="nv-vector-axis" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#687571"/></marker></defs><path d="M20 20H222" fill="none" stroke="#687571" stroke-width="1.5" marker-end="url(#nv-vector-axis)"/><path d="M20 20V162" fill="none" stroke="#687571" stroke-width="1.5" marker-end="url(#nv-vector-axis)"/><text x="9" y="12" class="nv-svg-code">(0,0)</text><text x="227" y="24" class="nv-svg-code">x</text><text x="16" y="176" class="nv-svg-code">y</text><rect x="40" y="60" width="160" height="80" fill="blue" stroke="black" stroke-width="2"/><circle cx="40" cy="60" r="4" fill="#f7f7f0" stroke="#176b5a" stroke-width="2"/><circle cx="200" cy="140" r="4" fill="#f7f7f0" stroke="#176b5a" stroke-width="2"/><text x="42" y="50" class="nv-svg-code">(10,20)</text><text x="149" y="158" class="nv-svg-code">(90,60)</text></svg></div>' +
      '<dl class="nv-attributes"><div><dt>' + h.L('Object', '对象') + '</dt><dd>' + h.L('Rectangle', '矩形') + '</dd></div><div><dt>' + h.L('Fill', '填充色') + '</dt><dd><span class="nv-colour-swatch nv-swatch-blue" aria-hidden="true"></span>' + h.L('Blue', '蓝色') + '</dd></div><div><dt>' + h.L('Line', '轮廓色') + '</dt><dd><span class="nv-colour-swatch nv-swatch-black" aria-hidden="true"></span>' + h.L('Black', '黑色') + '</dd></div></dl></div>';
    scene += reveal(h, 'How wide and tall is this rectangle?', '这个矩形的宽和高分别是多少？', '<p>' + h.L('Width: 90 − 10 = 80 coordinate units. Height: 60 − 20 = 40 coordinate units. These come from the two corner positions.', '宽：90 − 10 = 80 个坐标单位；高：60 − 20 = 40 个坐标单位。它们由两个角点的位置之差得到。') + '</p>');
    return figure(h, 'sys-vector', { en: 'Build the shape from its attributes', zh: '根据属性构建形状' }, scene, {
      en: 'The rectangle runs from (10,20) to (90,60), with blue fill and a black line. This illustration uses screen coordinates: x increases rightward and y downward. Enlarging the drawing keeps the object description; the screen still uses pixels.',
      zh: '矩形从 (10,20) 延伸到 (90,60)，填充为蓝色，轮廓为黑色。本图采用屏幕坐标：x 向右增大，y 向下增大。放大绘制时仍使用对象描述；屏幕最终依然使用像素显示。'
    });
  }

  function architecture(h) {
    var scene = '<div class="nv-computer"><div class="nv-processor"><h4>' + h.L('Processor · CPU', '处理器 · CPU') + '</h4><div class="nv-cpu-parts"><div><strong>' + h.L('ALU', '算术逻辑单元') + '</strong><span>' + h.L('Arithmetic and logic', '算术与逻辑运算') + '</span></div><div><strong>' + h.L('Control unit', '控制单元') + '</strong><span>' + h.L('Coordinates operations', '协调各项操作') + '</span></div><div><strong>' + h.L('Registers', '寄存器') + '</strong><span>' + h.L('Temporary storage', '临时存储') + '</span></div></div></div>' +
      '<div class="nv-bus-lanes"><div class="nv-bus nv-bus-address"><strong>' + h.L('Address bus', '地址总线') + '</strong><span class="nv-bus-line" aria-hidden="true"></span><span>' + h.L('Requested address', '要读取的地址') + '</span></div><div class="nv-bus nv-bus-data"><strong>' + h.L('Data bus', '数据总线') + '</strong><span class="nv-bus-line" aria-hidden="true"></span><span>' + h.L('Value read back', '读取后返回的值') + '</span></div></div>' +
      '<div class="nv-memory"><h4>' + h.L('Main memory', '主存储器') + '</h4><div class="nv-memory-slot" aria-hidden="true"></div><div class="nv-memory-slot nv-memory-selected">' + h.L('Stored value', '存储的值') + '</div><div class="nv-memory-slot" aria-hidden="true"></div></div></div>';
    scene += '<p class="nv-direction-key">' + h.L('Read operation: address goes CPU → memory; data comes memory → CPU.', '读取操作：地址从 CPU → 主存；数据从主存 → CPU。') + '</p>';
    scene += reveal(h, 'Does data only travel toward the CPU?', '数据只会向 CPU 传输吗？', '<p>' + h.L('No. The diagram shows a read. The data bus carries data in either direction: a write sends data from the processor toward memory.', '不是。图中展示的是读取。数据总线可以双向传输数据；写入时，数据从处理器发送至主存。') + '</p>');
    return figure(h, 'sys-architecture', { en: 'An address goes out; a value comes back', zh: '发送地址，取回数据' }, scene, {
      en: 'During this memory read, the CPU identifies a memory location using the address bus. Memory returns the stored value using the data bus. The CPU includes the ALU, control unit and registers.',
      zh: '在这次主存读取中，CPU 用地址总线指定存储位置，主存通过数据总线返回该处的值。CPU 包含算术逻辑单元、控制单元与寄存器。'
    });
  }

  function htmlTree(h) {
    function leaf(tag, en, zh) { return '<div class="nv-tree-leaf">' + h.C(tag) + '<span>' + h.L(en, zh) + '</span></div>'; }
    var scene = '<div class="nv-tree-root">' + h.C('html') + '<div class="nv-tree-children"><div class="nv-tree-branch nv-head-branch">' + h.C('head') + '<div class="nv-tree-children">' + leaf('title', 'Skate club · browser tab title', 'Skate club · 浏览器标签页标题') + '</div></div><div class="nv-tree-branch nv-body-branch">' + h.C('body') + '<div class="nv-tree-children"><div class="nv-tree-branch">' + h.C('div') + '<div class="nv-tree-children">' +
      leaf('h1', 'Weekend session', '周末活动') + leaf('p', 'Bring these items:', '请带上这些物品：') + '<div class="nv-tree-branch nv-list-branch">' + h.C('ul') + '<div class="nv-tree-children">' + leaf('li', 'Helmet', '头盔') + leaf('li', 'Water bottle', '水瓶') + '</div></div>' + leaf('img', 'skate.jpg · image', 'skate.jpg · 图片') + leaf('audio', 'welcome.mp3 · audio', 'welcome.mp3 · 音频') + leaf('video', 'warmup.mp4 · video', 'warmup.mp4 · 视频') + '</div></div></div></div></div></div>';
    scene += reveal(h, 'Are the two li elements inside ul?', '这两个 li 元素在 ul 内部吗？', '<p>' + h.L('Yes. They are children of ul. The ul itself is inside div, which is inside body. Nesting describes structure; indentation makes it easier to see.', '是。它们是 ul 的子元素。ul 又位于 div 内，div 位于 body 内。嵌套关系描述结构，缩进让它更容易看清。') + '</p>');
    return figure(h, 'web-html', { en: 'Read HTML as nested containers', zh: '把 HTML 看成逐层嵌套的容器' }, scene, {
      en: 'html contains head and body. head contains the tab title. body contains a div; that div contains the heading, paragraph, list, image, audio and video. The two li items belong inside ul.',
      zh: 'html 包含 head 与 body。head 包含标签页标题；body 包含一个 div，div 内有标题、段落、列表、图片、音频与视频。两个 li 项目位于 ul 内。'
    });
  }

  function cssTargets(h) {
    var scene = '<div class="nv-css-groups"><section class="nv-css-group"><h4>' + h.L('Shared class: two matches', '共享类：匹配两个元素') + '</h4><p class="nv-css-rule">' + h.C('.notice { color: blue; }') + '</p><div class="nv-target-down" aria-hidden="true">↓</div><div class="nv-css-demo nv-class-demo"><div><span class="nv-target-label">' + h.C('p class="notice"') + '</span><p>' + h.L('Bring a helmet.', '请带头盔。') + '</p></div><div><span class="nv-target-label">' + h.C('p class="notice"') + '</span><p>' + h.L('Arrive at 10 am.', '上午 10 点到达。') + '</p></div></div></section>' +
      '<section class="nv-css-group"><h4>' + h.L('Unique ID: one match', '唯一 ID：匹配一个元素') + '</h4><p class="nv-css-rule">' + h.C('#next-session { font-size: 24px; }') + '</p><div class="nv-target-down" aria-hidden="true">↓</div><div class="nv-css-demo nv-id-demo"><div><span class="nv-target-label">' + h.C('p id="next-session"') + '</span><p>' + h.L('Saturday', '星期六') + '</p></div></div></section></div>';
    scene += reveal(h, 'What would the element selector p match?', '元素选择器 p 会匹配哪些元素？', '<p>' + h.L('All three paragraphs. The .notice rule matches the two sharing that class; #next-session matches the paragraph with that ID. A selector chooses targets before its declarations style them.', '会匹配这三个段落。.notice 规则匹配共享该类的两个段落；#next-session 匹配具有该 ID 的段落。选择器先确定目标，再由声明设置样式。') + '</p>');
    return figure(h, 'web-css-selectors', { en: 'Connect each selector to its targets', zh: '把每个选择器对应到目标元素' }, scene, {
      en: 'The two notice paragraphs have blue text. The Saturday paragraph has 24px text and does not have the notice class. The ID is used once in this page example.',
      zh: '两个 notice 段落显示蓝色文字。Saturday 段落字号为 24px，它没有 notice 类。在这个页面示例中，该 ID 只使用一次。'
    });
  }

  function databaseKeys(h) {
    var scene = '<div class="nv-relational"><div class="nv-schema"><h4>' + h.C('Member') + '</h4><div class="nv-key-row nv-primary">' + h.C('memberID') + '<span>' + h.L('PK · unique', '主键 · 唯一') + '</span></div><div class="nv-key-row">' + h.C('name') + '</div></div>' +
      '<div class="nv-relationship"><strong>' + h.L('One → many', '一 → 多') + '</strong><span class="nv-relation-line" aria-hidden="true"></span><span>' + h.L('Match equal memberID values', '按相同 memberID 匹配') + '</span></div>' +
      '<div class="nv-schema"><h4>' + h.C('Loan') + '</h4><div class="nv-key-row nv-primary">' + h.C('loanID') + '<span>' + h.L('PK · unique', '主键 · 唯一') + '</span></div><div class="nv-key-row nv-foreign">' + h.C('memberID') + '<span>' + h.L('FK · may repeat', '外键 · 可重复') + '</span></div><div class="nv-key-row">' + h.C('item') + '</div></div></div>';
    scene += '<p class="nv-code-line nv-join-condition">' + h.C('Member.memberID = Loan.memberID') + '</p>';
    scene += reveal(h, 'Why may memberID repeat in Loan?', '为什么 Loan 中的 memberID 可以重复？', '<p>' + h.L('One member can have several loans. Those Loan records share the member’s ID, but each loan has its own unique loanID. A required foreign-key value must match an existing member.', '一位会员可以多次借用。这些 Loan 记录共享该会员的 ID，但每次借用都有唯一的 loanID。必填的外键值必须匹配已存在的会员。') + '</p>');
    return figure(h, 'db-keys', { en: 'A unique identity connects to many records', zh: '一个唯一标识关联多条记录' }, scene, {
      en: 'Member.memberID is a primary key; Loan.memberID is a foreign key. The example’s equi-join pairs records with equal memberID values and returns Member.name with Loan.item. loanID separately identifies each loan.',
      zh: 'Member.memberID 是主键；Loan.memberID 是外键。示例中的等值连接按相同 memberID 配对记录，返回 Member.name 与 Loan.item。loanID 单独标识每次借用。'
    });
  }

  var renderers = Object.freeze({
    'sdd-ipo': ipo,
    'sdd-assignment': assignment,
    'sdd-selection': selection,
    'sdd-arrays': arrays,
    'sdd-running-total': runningTotal,
    'sdd-validation': validation,
    'sdd-test-data': testData,
    'sys-binary': binary,
    'sys-bitmap': bitmap,
    'sys-vector': vector,
    'sys-architecture': architecture,
    'web-html': htmlTree,
    'web-css-selectors': cssTargets,
    'db-keys': databaseKeys
  });

  root.N5Visuals = Object.freeze({
    lessonIds: Object.freeze(Object.keys(renderers)),
    render: function (lessonId, options) {
      if (typeof lessonId !== 'string' || !Object.prototype.hasOwnProperty.call(renderers, lessonId)) return '';
      return renderers[lessonId](helpers(options));
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
