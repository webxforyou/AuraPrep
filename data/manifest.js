/* AuraPrep content registry: add content here only; the engines read it automatically.
   L('English','हिंदी') makes bilingual text. IDs must be unique and never renamed (progress is stored against them).
   After adding content, add an entry to `updates` so students get a bell notification. */
(function () {
  const L = (en, hi) => ({ en, hi: hi === undefined ? en : hi });

  const subjects = [
    { id: 'hindi', icon: '📝', name: L('Hindi', 'हिंदी'), examDate: '2027-03-02' },
    { id: 'english', icon: '🔤', name: L('English', 'अंग्रेज़ी'), examDate: '2027-03-09' },
    { id: 'maths', icon: '📐', name: L('Maths', 'गणित'), examDate: '2027-03-05' },
    { id: 'science', icon: '🔬', name: L('Science', 'विज्ञान'), examDate: '2027-03-15' },
    { id: 'social-science', icon: '🌏', name: L('Social Science', 'सामाजिक विज्ञान'), examDate: '2027-03-18' },
    { id: 'security', icon: '🛡️', name: L('Security', 'सुरक्षा'), examDate: '2027-02-25' }
  ];

  /* kind: portal | drive | note | link. category: book | note | paper | link. subject may be 'all'.
     Add offline:{sizeKB} ONLY for files stored in this repo (Drive and portals block in-app saving).
     Drive example:
     { id:'maths-paper-2026', subject:'maths', category:'paper', kind:'drive',
       title:L('Maths paper 2026','गणित प्रश्नपत्र 2026'), url:'https://drive.google.com/file/d/FILE_ID/view' } */
  const resources = [
    { id: 'portal-mpbse', subject: 'all', category: 'paper', kind: 'portal', title: L('MPBSE official portal', 'MPBSE आधिकारिक पोर्टल'), url: 'https://mpbse.nic.in/' },
    { id: 'portal-ncert', subject: 'all', category: 'book', kind: 'portal', title: L('NCERT textbooks (choose class 10)', 'NCERT पाठ्यपुस्तकें (कक्षा 10 चुनें)'), url: 'https://ncert.nic.in/textbook.php' },
    { id: 'portal-epathshala', subject: 'all', category: 'book', kind: 'portal', title: L('ePathshala e-books', 'ई-पाठशाला ई-पुस्तकें'), url: 'https://epathshala.nic.in/' },
    { id: 'portal-diksha', subject: 'all', category: 'link', kind: 'portal', title: L('DIKSHA lessons and videos', 'दीक्षा पाठ और वीडियो'), url: 'https://diksha.gov.in/' }
  ].concat(subjects.map((s) => ({
    id: 'note-' + s.id, subject: s.id, category: 'note', kind: 'note',
    title: L(s.name.en + ' quick revision', s.name.hi + ' त्वरित पुनरावृत्ति'),
    url: 'notes/' + s.id + '.html', offline: { sizeKB: 8 }
  })));


  /* Question bank loader. Each data/content-<subject>.js calls AURA_ADD once. Never rename an ID. */
  const T = (v) => (Array.isArray(v) ? L(v[0], v[1]) : L(v));
  window.AURA_ADD = function (pack) {
    const D = window.AURA_DATA, subject = pack.subject, strandOf = {};
    (pack.strands || []).forEach((s) => D.strands.push({ id: s[0], subject, name: T(s[1]) }));
    (pack.chapters || []).forEach((c) => { strandOf[c[0]] = c[1]; D.chapters.push({ id: c[0], subject, strand: c[1], no: c[2], title: T(c[3]) }); });
    (pack.q || []).forEach((r) => {
      const [type, id, ref, page, text] = r, q = { id, subject, type, q: T(text), page };
      if (type === 'match') { q.strand = ref; q.chapter = null; q.pairs = r[5].map((p) => [T(p[0]), T(p[1])]); q.explain = T(r[6]); }
      else {
        q.chapter = ref; q.strand = strandOf[ref] || null;
        if (type === 'mcq') { q.options = r[5].map(T); q.answer = r[6]; q.explain = T(r[7]); }
        else if (type === 'tf') { q.answer = r[5]; q.explain = T(r[6]); }
        else { q.accept = r[5]; q.explain = T(r[6]); }
      }
      D.questions.push(q);
    });
    (pack.games || []).forEach((g) => {
      const x = { id: g.id, type: g.type, subject, game: true, title: T(g.title), instructions: T(g.instructions) };
      if (g.buckets) { x.buckets = g.buckets.map(T); x.items = g.items.map((i) => [T(i[0]), i[1]]); }
      if (g.steps) x.steps = g.steps.map(T);
      D.labs.push(x);
    });
  };

  const prac = (id, subject, branch, title, aim, apparatus, procedure, columns, rows, precautions, viva) =>
    ({ id, subject, branch, title, aim, apparatus, procedure, columns, rows, precautions, viva });
  const practicals = [
    prac('phy-ohm', 'science', L('Physics', 'भौतिकी'), L("Verify Ohm's law", 'ओम के नियम का सत्यापन'),
      L('Study how current depends on potential difference.', 'विभवांतर और धारा का संबंध जानना।'),
      [L('Cells, resistor, ammeter, voltmeter, rheostat, key, wires', 'सेल, प्रतिरोधक, अमीटर, वोल्टमीटर, धारा नियंत्रक, कुंजी, तार')],
      [L('Connect ammeter in series, voltmeter in parallel.', 'अमीटर श्रेणी में, वोल्टमीटर पार्श्व में जोड़ें।'), L('Close the key and note V and I.', 'कुंजी बंद कर V, I लिखें।'), L('Adjust the rheostat for more readings.', 'धारा नियंत्रक बदलकर और पाठ्यांक लें।'), L('Find V/I and plot the graph.', 'V/I निकालें और ग्राफ बनाएँ।')],
      [L('V (volt)'), L('I (A)'), L('V/I (Ω)')], 4,
      [L('Keep connections tight.', 'जोड़ कसे रखें।'), L('Open the key between readings.', 'पाठ्यांकों के बीच कुंजी खोलें।')],
      [[L('Unit of resistance?', 'प्रतिरोध का मात्रक?'), L('Ohm', 'ओम')], [L('Shape of V–I graph?', 'V–I ग्राफ का आकार?'), L('Straight line through origin', 'मूल बिंदु से सरल रेखा')]]),
    prac('chem-ph', 'science', L('Chemistry', 'रसायन'), L('Find the pH of samples', 'नमूनों का pH ज्ञात करना'),
      L('Find pH of common solutions with pH paper.', 'pH पत्र से विलयनों का pH जानना।'),
      [L('Test tubes, pH paper, colour chart, dropper, samples', 'परखनली, pH पत्र, रंग चार्ट, ड्रॉपर, नमूने')],
      [L('Put a drop on pH paper.', 'pH पत्र पर बूँद डालें।'), L('Match with the colour chart.', 'रंग चार्ट से मिलाएँ।'), L('Note pH and nature.', 'pH और प्रकृति लिखें।')],
      [L('Sample', 'नमूना'), L('pH'), L('Nature', 'प्रकृति')], 4,
      [L('Use a clean dropper each time.', 'हर बार साफ ड्रॉपर लें।'), L('Never taste chemicals.', 'रसायन कभी न चखें।')],
      [[L('pH of pure water?', 'शुद्ध जल का pH?'), L('7')]]),
    prac('sec-fire', 'security', L('Vocational', 'व्यावसायिक'), L('Using a fire extinguisher', 'अग्निशामक का उपयोग'),
      L('Practise the PASS method safely.', 'PASS विधि का सुरक्षित अभ्यास।'),
      [L('Training extinguisher, fire class chart', 'प्रशिक्षण अग्निशामक, अग्नि वर्ग चार्ट')],
      [L('Raise the alarm; keep an exit behind you.', 'अलार्म बजाएँ; निकास पीछे रखें।'), L('Pull the pin.', 'पिन खींचें।'), L('Aim at the base.', 'आधार पर निशाना लगाएँ।'), L('Squeeze and sweep.', 'दबाकर दाएँ-बाएँ घुमाएँ।')],
      [L('Extinguisher', 'अग्निशामक'), L('Fire class', 'अग्नि वर्ग')], 3,
      [L('Practise only with a teacher.', 'केवल शिक्षक के साथ अभ्यास करें।'), L('Leave if the fire grows.', 'आग बढ़े तो बाहर निकलें।')],
      [[L('For an electrical fire?', 'बिजली की आग के लिए?'), L('CO₂ or dry powder', 'CO₂ या ड्राई पाउडर')]]),
    prac('sec-aid', 'security', L('Vocational', 'व्यावसायिक'), L('Bandaging a bleeding wound (not from textbook)', 'घाव पर पट्टी बाँधना (पाठ्यपुस्तक से नहीं)'),
      L('Control bleeding with pressure and a bandage.', 'दबाव और पट्टी से रक्तस्राव रोकना।'),
      [L('First aid box, gloves, gauze, roller bandage', 'प्राथमिक उपचार पेटी, दस्ताने, गॉज़, पट्टी')],
      [L('Check for danger and wear gloves.', 'खतरा जाँचें, दस्ताने पहनें।'), L('Press gauze firmly on the wound.', 'गॉज़ से घाव दबाएँ।'), L('Wrap, not too tight.', 'पट्टी बाँधें, बहुत कसकर नहीं।'), L('Call for medical help.', 'चिकित्सा सहायता बुलाएँ।')],
      [L('Step', 'चरण'), L('Done well?', 'सही हुआ?')], 4,
      [L('Do not pull out a stuck object.', 'धँसी वस्तु न निकालें।')],
      [[L('Is the bandage too tight?', 'पट्टी अधिक कसी है?'), L('Fingers should stay warm and pink.', 'उँगलियाँ गर्म और गुलाबी रहें।')]])
  ];

  const chk = (id, subject, items) => ({ id, subject, title: L('Practice checklist', 'अभ्यास सूची'), items });
  const checklists = [
    chk('chk-hindi', 'hindi', [L('Letter and application formats', 'पत्र व आवेदन प्रारूप'), L('Two essay outlines', 'दो निबंध रूपरेखाएँ'), L('Revise all three Kritika chapters', 'कृतिका के तीनों पाठ दोहराएँ'), L('Project file ready', 'परियोजना फ़ाइल तैयार')]),
    chk('chk-english', 'english', [L('One unseen passage daily', 'रोज़ एक अपठित गद्यांश'), L('Letter and paragraph writing', 'पत्र व अनुच्छेद लेखन'), L('Speaking practice', 'बोलने का अभ्यास'), L('Project file ready', 'परियोजना फ़ाइल तैयार')]),
    chk('chk-maths', 'maths', [L('Formula notebook', 'सूत्र कॉपी'), L('Construction practice', 'रचना अभ्यास'), L('Graphs of linear equations', 'रैखिक समीकरण ग्राफ'), L('Project file ready', 'परियोजना फ़ाइल तैयार')]),
    chk('chk-sst', 'social-science', [L('Map: rivers and dams', 'मानचित्र: नदियाँ और बाँध'), L('Map: soils and minerals', 'मानचित्र: मिट्टी और खनिज'), L('Freedom movement timeline', 'स्वतंत्रता आंदोलन समय-रेखा'), L('Project file ready', 'परियोजना फ़ाइल तैयार')])
  ];

  /* A new step/decision drill only needs a new {type:'scenario'} entry. A new KIND of lab:
     add src:'js/my-lab.js' and call AuraLabs.register('my-type', fn) in that file. */
  const labs = [
    { id: 'lab-ohm', type: 'ohm', subject: 'science', title: L("Ohm's Law Circuit", 'ओम का नियम परिपथ'), instructions: L('Move the sliders and set the current to each target.', 'स्लाइडर चलाकर धारा को हर लक्ष्य पर लाएँ।'), targets: [2, 0.5, 1.5] },
    { id: 'lab-ph', type: 'ph', subject: 'science', title: L('pH Strip Tester (approximate values)', 'pH पट्टी परीक्षक (अनुमानित मान)'), instructions: L('Tap a sample, watch the strip, then decide its nature.', 'नमूना चुनें, पट्टी देखें, प्रकृति बताएँ।'),
      samples: [[L('Lemon juice', 'नींबू रस'), 2], [L('Vinegar', 'सिरका'), 3], [L('Milk', 'दूध'), 6], [L('Pure water', 'शुद्ध जल'), 7], [L('Baking soda', 'खाने का सोडा'), 9], [L('Soap water', 'साबुन का पानी'), 10], [L('NaOH solution', 'NaOH विलयन'), 13]] },
    { id: 'lab-security', type: 'scenario', subject: 'security', title: L('Security Trade Drill', 'सुरक्षा ट्रेड अभ्यास'), instructions: L('Tap the steps in order, then make the decision.', 'चरण सही क्रम में चुनें, फिर निर्णय लें।'),
      scenarios: [
        { title: L('Fire Safety', 'अग्नि सुरक्षा'), steps: [L('Raise the alarm', 'अलार्म बजाएँ'), L('Call 101', '101 पर फ़ोन करें'), L('Guide people to the exit', 'लोगों को निकास तक ले जाएँ'), L('Count at the assembly point', 'सभा स्थल पर गिनती करें')],
          question: L('Smoke fills a corridor. What do you do?', 'गलियारे में धुआँ है। क्या करेंगे?'), options: [L('Stay low, use the stairs', 'झुककर सीढ़ियों से निकलें'), L('Use the lift', 'लिफ्ट लें'), L('Go back for bags', 'बैग लेने लौटें')], answer: 0, explain: L('Smoke rises and lifts can fail.', 'धुआँ ऊपर उठता है और लिफ्ट रुक सकती है।') },
        { title: L('Visitor Entry', 'आगंतुक प्रवेश'), steps: [L('Greet and ask the purpose', 'अभिवादन कर उद्देश्य पूछें'), L('Check identity', 'पहचान जाँचें'), L('Confirm with the host', 'मेज़बान से पुष्टि करें'), L('Record details and issue a visitor pass', 'विवरण लिखकर विज़िटर पास दें')],
          question: L('A visitor has no ID and insists on entering.', 'बिना पहचान पत्र आगंतुक अंदर जाने पर अड़ा है।'), options: [L('Let them in', 'जाने दें'), L('Politely stop and inform supervisor', 'विनम्रता से रोकें, पर्यवेक्षक को बताएँ'), L('Shout', 'चिल्लाएँ')], answer: 1, explain: L('Follow procedure and escalate calmly.', 'प्रक्रिया मानें और शांति से सूचना दें।') },
        { title: L('First Aid', 'प्राथमिक उपचार'), steps: [L('Check for danger', 'खतरा जाँचें'), L('Check response', 'प्रतिक्रिया जाँचें'), L('Call 108 (not from textbook)', '108 पर फ़ोन करें (पाठ्यपुस्तक से नहीं)'), L('Check breathing and give care', 'साँस जाँचें और उपचार दें')],
          question: L('Someone has a minor burn. First action?', 'किसी को हल्का जला है। पहला कदम?'), options: [L('Apply ice', 'बर्फ लगाएँ'), L('Cool under running water', 'बहते पानी से ठंडा करें'), L('Apply toothpaste', 'टूथपेस्ट लगाएँ')], answer: 1, explain: L('Use cool running water for about 20 minutes.', 'लगभग 20 मिनट बहता ठंडा पानी डालें।') }
      ] }
  ];

  const updates = [
    { id: 'upd-launch', title: L('Welcome to AuraPrep', 'AuraPrep में स्वागत है'), body: L('Quizzes, practicals, mini-labs and quick notes are ready.', 'क्विज़, प्रायोगिक, मिनी-लैब और त्वरित नोट्स तैयार हैं।') },
    { id: 'upd-250', title: L('Version 2.5.0', 'संस्करण 2.5.0'), body: L('Subject hubs, search, profile page and cross-device progress sync.', 'विषय हब, खोज, प्रोफ़ाइल पेज और सभी फ़ोन पर प्रगति सिंक।') }
  ];

  window.AURA_DATA = { schemaVersion: 2, contentVersion: 'c2', exam: { countdownTo: '2027-02-25T09:00:00+05:30' }, subjects, resources, strands: [], chapters: [], questions: [], practicals, checklists, labs, updates };
})();
