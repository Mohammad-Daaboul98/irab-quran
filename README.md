# إعراب

تطبيق ويب شخصي يعلّم الإعراب، وفيه القرآن كاملًا مع إعراب كل كلمة. يعمل بلا إنترنت ما عدا التلاوات، وكل ما يكتبه المستخدم يبقى على جهازه (IndexedDB). لا يوجد خادم ولا حسابات.

## الأدوات

React 19 وTypeScript وVite وTailwind CSS 4. المكونات في `src/components.tsx` على طريقة shadcn/ui فوق Base UI (اللوح السفلي والمفاتيح)، والأيقونات من lucide. React Query يقرأ من IndexedDB (Dexie) ومن بيانات القرآن، ويعمل بلا شبكة (`networkMode: 'always'`). الألوان الفاتحة والداكنة متغيرات في أول `src/style.css`.

الزجاج على الأشرطة والأزرار العائمة واللوح فقط، والآيات على سطح سادة. الأجهزة الضعيفة ومن يفعّل «تقليل الشفافية» يحصلون على سطح سادة، ويمكن تغييره من الإعدادات.

## التشغيل

```bash
yarn install
yarn prepare:data   # مرة واحدة: ينزّل المصادر ويبني ملفات البيانات في public والأيقونات (يحتاج python3)
yarn dev            # أثناء التطوير
yarn build          # نسخة الاستضافة في dist
yarn build:single   # ملف واحد: dist-single/irab-app.html
yarn test           # يحتاج أن تبني النسختين أولًا
```

## النشر

ارفع محتويات `dist` إلى أي استضافة ثابتة عليها HTTPS (Nginx أو Vercel). بعد أول فتح يحفظ المتصفح كل الملفات ويعمل بلا إنترنت. لا تضع cache طويلًا على `sw.js` و`index.html`:

```nginx
location / { try_files $uri $uri/ =404; add_header Cache-Control "no-cache"; }
location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
```

النسخة المنشورة: https://irab-quran.vercel.app (مشروع `irab-quran` على Vercel). للنشر من جديد من مجلد المصدر: `vercel --prod`. الإعدادات في `vercel.json`.

## التثبيت والتحديث (PWA)

- `src/install.tsx`: زر تثبيت على Android حيث يسمح المتصفح، وخطوات قصيرة على iPhone.
- `src/sw.js`: يحفظ كل ملفات النسخة. النسخة الجديدة تنتظر حتى يضغط المستخدم «حدّث»، والبيانات في IndexedDB لا تتغير.
- على iPhone للتطبيق المثبّت تخزين منفصل عن Safari. ثبّته قبل كتابة الملاحظات، أو انقلها بملف النسخة الاحتياطية.

## الشعار

`src/logo.svg` رسم أصلي لهذا التطبيق: مصحف مفتوح فوقه ضمة، وعلى صفحتيه خطوط الحالات الأربع نفسها التي تظهر تحت الكلمات (الرفع والنصب والجر والجزم)، وخلفه نجمة ثمانية كالتي على أرقام الآيات. منه تنتج كل الأيقونات في `yarn prepare:data`.

## امتحان الإعراب

`src/exam.ts` و`src/exam.tsx`: خمس كلمات يعربها المستخدم جزءًا جزءًا (النوع، ثم الموقع والحالة والعلامة، أو نوع الفعل وحالته وعلامته). كل جزء يُصحَّح وحده مع السبب والدرس، والعلامة من عشرة بأنصاف. الأخطاء تدخل المراجعة، والعلامات تُحفظ في IndexedDB وتدخل النسخة الاحتياطية.

الجواب اختيار وليس كتابة، لأن تصحيح النص الحر غير مضمون. لا تدخل الامتحان كلمة إعرابها غير مؤكد في المصدر، ولا تابع خالفت حالته حالة متبوعه، ولا الخبر أو المفعول المتعدد، ولا المبتدأ النكرة، ولا المضارع بحذف النون بعد عاطف. واختيار موقع قريب تختلف فيه الكتب (نعت أو بدل، حال أو تمييز، نعت الخبر أو خبر ثانٍ) لا يُحسب له ولا عليه.

## صفحات المصحف

`src/leaf.tsx` و`src/pages.ts`: ‏٦٠٤ صفحات بأسطر مصحف المدينة (١٤٤١هـ). تفتح أولًا بها صفحة «المصحف»، وتُقلب بالسحب، والضغط على آية يفتح خياراتها: القراءة من هنا، والتفسير، والإعراب، وعلامة، وملاحظة.

- `public/pages.json`: مواضع كلمات كل سطر في خط QCF4. و`public/r/hafs.json` نص الصفحات نفسها من وثيقة مجمع الملك فهد، ومعه خط المجمع `hafs.ttf`. يتوقف `prepare` إن اختلفت آيات أي سطر بين المصدرين، وهي متطابقة في الصفحات كلها.
- خطوط QCF4 (‏٤٨ ملفًا، نحو ٣٥ ميغابايت) ليست في المستودع ولا على خادم التطبيق: شروطها تمنع إعادة النشر. يحمّلها جهاز المستخدم من jsDelivr كما يشرح مشروعها، وتبقى في مخزن `mushaf-v1`. «احفظ صفحات المصحف كاملة» يحمّلها كلها.
- إن لم يصل خط الصفحة ظهرت الأسطر نفسها بخط المجمع العادي، وهو محفوظ مع التطبيق.
- الروابط: `#mushaf` آخر مكان، و`#a-2-255` صفحة آية، و`#page-50` صفحة برقمها، و`#index` الفهرس والبحث، و`#s-2-255` الإعراب كلمة كلمة.

## الروايات

`src/riwaya.ts`: ثماني روايات من القراءات السبع لها نص منشور من مجمع الملك فهد: حفص، وشعبة، وورش، وقالون، والدوري والسوسي عن أبي عمرو، والبزي، وقنبل.

- الباقي (هشام، وابن ذكوان، وخلف، وخلاد، وأبو الحارث، والدوري عن الكسائي) غير موجود عمدًا: لم نجد له نصًا من جهة معروفة. لا تشتقّ نص رواية من رواية أخرى.
- `scripts/riwayat.mjs` يحوّل وثيقة كل رواية إلى `public/r/<id>.json`: الصفحات، و`to` (رقم الآية المقابلة في حفص لكل آية)، و`from` بالعكس. المقابلة بمحاذاة الكلمات، وتُستعمل للتنقل فقط، ولا تمس النص.
- نص قنبل منشور آيةً آية مع صفحة كل آية وأول سطر وآخر سطر لها، وهي مواضع مصحف البزي نفسها في الآيات كلها. فيؤخذ من البزي مكان نهاية السطر داخل الآية، والنص من قنبل وحده.
- لا يدخل من `public/r` في الحفظ المسبق إلا حفص. كل رواية تُحمّل عند اختيارها وتبقى في `mushaf-v1`. غيّر `V` في `src/riwaya.ts` إن تغيّرت الملفات.
- الإعراب والتفسير وصوت الكلمة لحفص وحدها، ولا تظهر على صفحات رواية أخرى. `#a-…` رقم الآية في حفص دائمًا، و`#r-warsh-2-253` رقمها في روايتها، وكذلك العلامة `2:253@warsh`.
- التلاوة ملف لكل سورة من MP3Quran، مع توقيت الآيات من واجهتهم. إن لم يطابق التوقيت عدد آيات الرواية تُسمع السورة من أولها بلا تتبع. و`/timing` في إعدادات النشر يمرر طلب التوقيت إن منعه المتصفح.

## الصوت

- `src/audio.ts` فيه القراء والروابط والمشغّل. التلاوات من خوادم Quran Foundation، ومنها نسختا الحصري وتسجيل أيمن سويد من EveryAyah. لا ينشر التطبيق أي ملف صوت بنفسه.
- صوت الكلمة: `audio.qurancdn.com/wbw/SSS_VVV_WWW.mp3`، والرقم الأخير ترتيب الكلمة في الآية. لا تأخذ الرابط من `audio_url` في واجهة `api.quran.com/api/v4`، لأنه يعدّ علامات الوقف كلمات فيعطي الكلمة المجاورة.
- صوت الكلمة تسجيل واحد مع كل القراء، والتطبيق يقول ذلك عند اختيار القارئ. تسجيل أيمن سويد (`Ayman_Sowaid_64kbps`، ‏6236 ملفًا، ملف لكل آية) ليس في واجهة Quran Foundation، فلا تتلوّن الكلمات أثناء تلاوته (`plain` في `RECITERS`).
- كلمات قليلة بلا ملف في المصدر، والتطبيق يتجاوزها وينبّه.
- البسملة تُشغّل من أول الفاتحة قبل كل سورة إلا الفاتحة والتوبة.
- «احفظ صوت السورة» يضع ملفاتها في Cache Storage على جهاز المستخدم. لا يعمل ذلك في نسخة الملف الواحد.
- سماع الإعراب (`src/voice.ts` و`src/listen.tsx`): القارئ يقول الكلمة، ثم يشرحها صوت الجهاز (Web Speech API)، وهو صوت آلي وليس صوت شيخ. صوت الجهاز لا ينطق كلمات القرآن: حين يذكر الشرح كلمة من الآية تُسمع من تسجيل القارئ. يفضّل التطبيق صوتًا مثبّتًا على الجهاز لأنه يعمل بلا إنترنت، وإن لم يجد صوتًا عربيًا يقول ذلك ويشرح كيف يُضاف.
- شروط Quran Foundation تطلب ذكر المصدر والقارئ، وتمنع إعادة استضافة الملفات. EveryAyah لا يذكر رخصة مكتوبة. راجع ذلك قبل أي استعمال غير شخصي.

## داخل Flutter

انسخ `dist` كاملًا إلى `assets/irab/` في مشروع Flutter. في `pubspec.yaml`:

```yaml
dependencies:
  flutter_inappwebview: ^6.1.5
  path_provider: ^2.1.5
  share_plus: ^10.1.4
  flutter_tts: ^4.2.5
flutter:
  assets:
    - assets/irab/
    - assets/irab/assets/
```

```dart
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

// المنفذ ثابت دائمًا: لو تغيّر لصار عنوانًا جديدًا وضاعت الملاحظات المحفوظة
final server = InAppLocalhostServer(documentRoot: 'assets/irab', port: 8765);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await server.start();
  runApp(const MaterialApp(debugShowCheckedModeBanner: false, home: IrabPage()));
}

class IrabPage extends StatefulWidget {
  const IrabPage({super.key});
  @override
  State<IrabPage> createState() => _IrabPageState();
}

class _IrabPageState extends State<IrabPage> {
  InAppWebViewController? web;
  final tts = FlutterTts();

  /// WebView في Android لا يعرف الكلام، فيتكلم التطبيق بدلًا منه. شرح الإعراب يصمت بدون هذه الدوال الثلاث
  void addVoice(InAppWebViewController c) {
    c.addJavaScriptHandler(handlerName: 'canSpeak', callback: (_) async {
      if (await tts.isLanguageAvailable('ar') != true) return false;
      await tts.setLanguage('ar');
      await tts.awaitSpeakCompletion(true);
      return true;
    });
    c.addJavaScriptHandler(handlerName: 'speak', callback: (args) async {
      // السرعة العادية في flutter_tts هي 0.5
      await tts.setSpeechRate((args[1] as num).toDouble() * 0.5);
      return await tts.speak(args[0] as String) == 1;
    });
    c.addJavaScriptHandler(handlerName: 'stopSpeaking', callback: (_) => tts.stop());
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) async {
          if (didPop) return;
          final navigator = Navigator.of(context);
          if (await web?.canGoBack() ?? false) {
            await web!.goBack();
          } else {
            await navigator.maybePop();
          }
        },
        child: Scaffold(
          body: SafeArea(
            child: InAppWebView(
              initialUrlRequest: URLRequest(url: WebUri('http://localhost:8765/index.html')),
              initialSettings: InAppWebViewSettings(domStorageEnabled: true, databaseEnabled: true, mediaPlaybackRequiresUserGesture: false, allowsInlineMediaPlayback: true),
              onWebViewCreated: (c) {
                web = c;
                addVoice(c);
                c.addJavaScriptHandler(
                  handlerName: 'saveBackup',
                  callback: (args) async {
                    final dir = await getTemporaryDirectory();
                    final file = File('${dir.path}/${args[1] as String}');
                    await file.writeAsString(args[0] as String);
                    await Share.shareXFiles([XFile(file.path, mimeType: 'application/json')]);
                  },
                );
              },
            ),
          ),
        ),
      );
}
```

على Android اسمح بالاتصال غير المشفّر للعنوان `localhost` فقط عبر `network_security_config`. على iOS أضف `NSAllowsLocalNetworking` تحت `NSAppTransportSecurity`.

إعدادا `mediaPlaybackRequiresUserGesture` و`allowsInlineMediaPlayback` حتى تنتقل التلاوة من آية إلى آية وحدها. أضف إذن `INTERNET` في Android للتلاوات، وفي `AndroidManifest.xml` عنصر `<queries>` فيه `<intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>` لصوت الشرح.

هذا المثال لم يُجرَّب على جهاز بعد.

## البيانات

`public/irab.json` ينتج من `scripts/build_data.py`:

```bash
python3 -I scripts/build_data.py Quranic.csv quran-uthmani.txt public
```

- الإعراب: `Quranic.csv` من https://github.com/NoorBayan/Quranic (MIT)، وهو مبني على Quranic Arabic Corpus: https://corpus.quran.com
- النص: `quran-uthmani.txt` من https://github.com/quranacademy/quran-text، ومصدره مشروع تنزيل https://tanzil.net ومجمع الملك فهد. لا يُعدَّل النص.
- `src/irab.ts` يحوّل رموز المصدر إلى جمل عربية، وفيه `FIXES`: ثلاث كلمات صُحّحت يدويًا، ويظهر ذلك للمستخدم.
- الدروس في `src/lessons.txt`، وطريقة كتابتها واضحة من أول درس فيه.

## المصادر والحقوق

مشروع شخصي غير تجاري. لا يوجد في هذا المستودع نص القرآن ولا بيانات الإعراب ولا التفسير ولا ملفات صوت: ينزّل `scripts/prepare.mjs` الثلاثة الأولى بنسخ محددة، والصوت يُسمع من خوادم أصحابه.

- الإعراب: Quranic Treebank من NoorBayan (https://github.com/NoorBayan/Quranic). ملفاته مفتوحة الرخصة، لكنه مبني على Quranic Arabic Corpus (https://corpus.quran.com)، وشروطه للبحث والاستعمال غير التجاري. خذ إذنًا قبل أي استعمال تجاري.
- نص القرآن: مشروع تنزيل (https://tanzil.net) عبر quran-text من Quran Academy. يُسمح باستعماله مع ذكر المصدر، ويُمنع تغيير النص.
- صفحات المصحف: مجمع الملك فهد لطباعة المصحف الشريف (https://qurancomplex.gov.sa). وثيقة حفص وخطها كما نشرهما المجمع، بلا تعديل، وخطه يُنسخ ويوزَّع مجانًا ولا يباع ولا يُعدَّل. مواضع الكلمات من quran-qcf4 (https://github.com/MohamadHajjRabee/quran-qcf4) برخصة MIT، وخطوطه للعرض فقط ولا يُعاد نشرها.
- الروايات الأخرى: وثائق مجمع الملك فهد وخطوطه كما نشرها، عبر tarjuman-riwayat (https://github.com/namat4131-lgtm/tarjuman-riwayat)، وقنبل عبر quran-data-kfgqpc (https://github.com/thetruetruth/quran-data-kfgqpc). وتلاواتها من MP3Quran (https://mp3quran.net)، ولا يذكر الموقع شروط استعمال.
- التفسير: التفسير الميسر، مجمع الملك فهد لطباعة المصحف الشريف، من موسوعة القرآن الكريم (https://quranenc.com)، الإصدار 1.0.1. تسمح QuranEnc بإعادة النشر بشروط: لا تعديل ولا إضافة ولا حذف، وذكر الناشر والمصدر ورقم الإصدار، وإبلاغهم بأي ملاحظة، ومتابعة الإصدارات الجديدة. النص هنا كما نُشر، والآيات التي يفسرها الكتاب معًا تظهر بمداها.
- التلاوات وصوت الكلمات: Quran Foundation (https://quran.com)، وتسجيلات الحصري وأيمن سويد من EveryAyah (https://everyayah.com)، ولم نجد لها رخصة مكتوبة. الحقوق للقراء وأصحاب التسجيلات.
- الخطوط: Amiri Quran وIBM Plex Sans Arabic، برخصة SIL OFL 1.1، وتأتي من حزمتي `@fontsource`.
- الدروس وصياغة الإعراب كُتبت لهذا التطبيق، ولم يراجعها مختص.
