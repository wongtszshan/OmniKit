/**
 * 吉日小签：内容库
 * ------------------------------------------------------------
 * 每一层都是一个列表，程序按日期从每个列表里各挑一个，组合成当天的卡片。
 * 想加内容，直接往列表里加一行就行，组合数会自动变多。
 *
 * 宜 / 忌 的 tag：同一张卡里，宜和忌不会出现同一个 tag（避免「宜早睡」又「忌早睡」）
 */
window.DAILY = {
  /* 宜：轻松、生活化 */
  good: [
    { t: 'sleep', zh: '早点睡觉' },
    { t: 'coffee', zh: '喝一杯好咖啡' },
    { t: 'tidy', zh: '整理桌面' },
    { t: 'walk', zh: '出门散步' },
    { t: 'draw', zh: '画几笔速写' },
    { t: 'call', zh: '给老朋友发消息' },
    { t: 'cook', zh: '自己做顿饭' },
    { t: 'read', zh: '读几页书' },
    { t: 'water', zh: '多喝水' },
    { t: 'photo', zh: '随手拍照' },
    { t: 'music', zh: '听一张老专辑' },
    { t: 'plant', zh: '给植物浇水' },
    { t: 'stretch', zh: '伸个懒腰' },
    { t: 'learn', zh: '学一个新单词' },
    { t: 'sun', zh: '晒晒太阳' },
    { t: 'thanks', zh: '说声谢谢' },
    { t: 'fruit', zh: '吃一份水果' },
    { t: 'clean', zh: '清理手机相册' },
    { t: 'plan', zh: '列明天的清单' },
    { t: 'craft', zh: '钩几行毛线' },
    { t: 'tea', zh: '泡一壶热茶' },
    { t: 'sky', zh: '抬头看看天' },
    { t: 'smile', zh: '对镜子笑一下' },
    { t: 'nap', zh: '午后小睡' },
    { t: 'diary', zh: '写三行日记' },
    { t: 'shower', zh: '泡个热水澡' },
    { t: 'flower', zh: '买一束花' },
    { t: 'pet', zh: '撸猫撸狗' },
    { t: 'song', zh: '哼一首歌' },
    { t: 'slow', zh: '慢慢吃饭' }
  ],

  /* 忌：轻松、带点幽默 */
  bad: [
    { t: 'sleep', zh: '熬夜刷手机' },
    { t: 'coffee', zh: '空腹喝咖啡' },
    { t: 'tidy', zh: '把东西乱丢' },
    { t: 'buy', zh: '冲动下单' },
    { t: 'angry', zh: '生闷气' },
    { t: 'compare', zh: '跟别人比较' },
    { t: 'skip', zh: '不吃早餐' },
    { t: 'sit', zh: '久坐不动' },
    { t: 'worry', zh: '想太多' },
    { t: 'late', zh: '拖到最后一刻' },
    { t: 'argue', zh: '在网上吵架' },
    { t: 'sugar', zh: '一口气吃完零食' },
    { t: 'water', zh: '忘记喝水' },
    { t: 'rush', zh: '匆匆忙忙' },
    { t: 'promise', zh: '答应做不到的事' },
    { t: 'scroll', zh: '无限刷短视频' },
    { t: 'cold', zh: '吃太冰的东西' },
    { t: 'self', zh: '对自己太严格' },
    { t: 'nap', zh: '睡过头' },
    { t: 'spend', zh: '乱花钱' },
    { t: 'gossip', zh: '说别人闲话' },
    { t: 'skipmeal', zh: '饿着肚子开会' },
    { t: 'phone', zh: '边走路边看手机' },
    { t: 'mess', zh: '把房间弄乱' },
    { t: 'sigh', zh: '一直叹气' }
  ],

  /* 一句祝福 */
  blessing: [
    '今天的你，比昨天更可爱一点。',
    '好运正在排队，马上就到。',
    '慢慢来，一切都来得及。',
    '你值得一个温柔的晚上。',
    '小事顺利，大事也会顺利。',
    '今天适合被喜欢的事情包围。',
    '心情放晴，万事皆可。',
    '吃饱睡好，就是最大的好运。',
    '有人在悄悄为你开心。',
    '把今天过成想要的样子。',
    '你的努力，有人看得见。',
    '今天的小确幸，记得接住。',
    '平平淡淡，也是好日子。',
    '遇到的人和事，都刚刚好。',
    '运气在路上，你也在路上。',
    '今天可以对自己好一点。',
    '答案会在不经意时出现。',
    '保持可爱，保持好奇。',
    '世界很大，也很温柔。',
    '今日宜开心，忌不开心。'
  ],

  /* 幸运色：名字 + 色值（卡片上会显示色块） */
  colors: [
    { zh: '樱花粉', hex: '#f7a1c4' },
    { zh: '奶油黄', hex: '#ffe08a' },
    { zh: '薄荷绿', hex: '#8fdcb5' },
    { zh: '雾霾蓝', hex: '#8fb3dd' },
    { zh: '薰衣草紫', hex: '#b9a2f0' },
    { zh: '蜜桃橘', hex: '#ffb38a' },
    { zh: '珊瑚红', hex: '#f47c7c' },
    { zh: '天空蓝', hex: '#86cdf5' },
    { zh: '抹茶绿', hex: '#a8c97f' },
    { zh: '焦糖棕', hex: '#c9895b' },
    { zh: '月光白', hex: '#f3efe6' },
    { zh: '葡萄紫', hex: '#9b6bc9' }
  ],

  /* 幸运物：图片在 assets/item-<id>.png，名字跟图片对应 */
  items: [
    { id: 'coffee', zh: '一杯好咖啡' },
    { id: 'clover', zh: '四叶草' },
    { id: 'umbrella', zh: '小雨伞' },
    { id: 'key', zh: '小钥匙' },
    { id: 'star', zh: '小星星' },
    { id: 'heart', zh: '一颗爱心' },
    { id: 'moon', zh: '弯弯月亮' },
    { id: 'flower', zh: '一朵小花' },
    { id: 'candy', zh: '水果糖' },
    { id: 'letter', zh: '一封信' }
  ],

  /* 主角：图片在 assets/char-<n>.png */
  characters: [
    { img: 'char-1.png', zh: '企鹅' },
    { img: 'char-2.png', zh: '青蛙' },
    { img: 'char-3.png', zh: '小猫' },
    { img: 'char-4.png', zh: '柴犬' },
    { img: 'char-5.png', zh: '狐狸' },
    { img: 'char-6.png', zh: '小兔' }
  ],

  /* 背景：图片在 assets/bg-<n>.jpg；c1 / c2 是配套的卡片点缀色 */
  backgrounds: [
    { img: 'bg-1.jpg', zh: '粉色云朵', c1: '#ffd6e6', c2: '#ffe9d6' },
    { img: 'bg-2.jpg', zh: '春天草地', c1: '#d6f2c4', c2: '#d9efff' },
    { img: 'bg-3.jpg', zh: '紫色小屋', c1: '#ead9ff', c2: '#ffe0f0' },
    { img: 'bg-4.jpg', zh: '星月夜空', c1: '#d9dcff', c2: '#efe2ff' }
  ],

  /* 边框（代码生成） */
  frames: ['solid', 'stitch', 'double']
};
