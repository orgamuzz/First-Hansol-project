/* 문장 분석기: 서버 없이 브라우저에서 돌아가는 규칙 기반 분석.
   소리 포인트(연음·축약), 구동사·표현, 문법 패턴, 확인할 단어를 찾는다. */
(function () {
  // ---------- 구동사 / 표현: "동사 소사|뜻" ----------
  const PV = `
get up|일어나다;get over|극복하다, 회복하다;get along with|~와 잘 지내다;get along|잘 지내다;get back to|~에게 다시 연락하다;get back|돌아오다, 되찾다;get by|그럭저럭 살아가다;get rid of|~을 없애다;get out of|~에서 빠져나오다;get into|~에 빠지다, 관심을 갖다;get on|타다, 잘 지내다;get off|내리다;get through|견뎌내다, 통과하다;get used to|~에 익숙해지다;get away with|~을 무사히 넘기다;
go on|계속하다, (일이) 일어나다;go through|겪다, 살펴보다;go over|검토하다;go out|외출하다, (불이) 꺼지다;go back|돌아가다;go ahead|어서 하세요, 진행하다;go for|선택하다, 시도하다;go with|~로 고르다, 어울리다;go off|울리다, 터지다;go up|오르다;go down|내려가다;
come up with|생각해 내다;come up|(화제·일이) 생기다;come back|돌아오다;come on|어서, 제발;come across|우연히 마주치다;come out|나오다, 밝혀지다;come over|들르다;come down to|결국 ~의 문제이다;come in|들어오다;come along|함께 가다, 진척되다;
look for|찾다;look forward to|~을 기대하다;look up to|존경하다;look up|찾아보다;look after|돌보다;look into|조사하다;look out|조심하다;look at|보다;look back on|되돌아보다;look back|되돌아보다;look around|둘러보다;
take off|이륙하다, 벗다, 뜨다;take on|맡다;take over|인계받다, 장악하다;take up|(시간·공간을) 차지하다, 시작하다;take care of|돌보다, 처리하다;take out|꺼내다;take back|취소하다, 반품하다;take after|닮다;
make up|지어내다, 화해하다, 구성하다;make up for|보상하다, 만회하다;make out|알아보다, 이해하다;make sure|확실히 하다;make sense|말이 되다, 이해되다;
put on|입다, (무게가) 늘다;put off|미루다;put up with|참다;put away|치우다;put out|(불을) 끄다;put together|조립하다, 모으다;put down|내려놓다, 깎아내리다;
turn on|켜다;turn off|끄다;turn out|~로 드러나다;turn down|거절하다, 줄이다;turn up|나타나다, 키우다;turn into|~로 변하다;turn around|돌아서다, 호전되다;
give up|포기하다;give in|굴복하다;give back|돌려주다;give away|나눠 주다, 누설하다;
find out|알아내다;figure out|알아내다, 해결하다;work out|운동하다, 잘 풀리다, 해결하다;point out|지적하다;check out|확인하다, 살펴보다;check in|체크인하다, 안부를 묻다;
carry on|계속하다;carry out|수행하다;keep up with|따라가다;keep up|유지하다;keep on|계속 ~하다;keep going|계속 가다;
run out of|~이 다 떨어지다;run out|다 떨어지다;run into|우연히 만나다, 부딪히다;run away|도망가다;
set up|설치하다, 세우다;show up|나타나다;show off|과시하다;end up|결국 ~하게 되다;grow up|자라다;pick up|줍다, 데리러 가다, 익히다;
break down|고장 나다, 무너지다;break up|헤어지다;break into|침입하다;break out|발발하다;
bring up|(화제를) 꺼내다, 키우다;bring back|되살리다;bring about|일으키다;
call off|취소하다;call back|다시 전화하다;catch up with|따라잡다;catch up|따라잡다, 근황을 나누다;
calm down|진정하다;cheer up|기운 내다;hang out|어울려 놀다;hang on|잠깐 기다려;hang up|전화를 끊다;
hold on|잠깐 기다려, 꽉 잡다;hold back|참다, 억제하다;
fill out|작성하다;fill in|채우다, 대신하다;fall apart|무너지다;fall behind|뒤처지다;fall for|반하다, 속다;
let down|실망시키다;let go of|놓아주다;let go|놓아주다;sort out|해결하다, 정리하다;
stand out|눈에 띄다;stand for|상징하다;stand up for|옹호하다;
think about|~에 대해 생각하다;think over|곰곰이 생각하다;throw away|버리다;try on|입어 보다;try out|시험해 보다;
wake up|깨다;warm up|준비운동하다;wrap up|마무리하다;write down|적다;cut down on|줄이다;cut off|자르다, 끊다;
deal with|다루다, 처리하다;depend on|~에 달려 있다, 의지하다;rely on|의지하다;count on|믿다, 의지하다;
pay off|성과를 내다, 다 갚다;pay back|갚다;pass out|기절하다;pass away|돌아가시다;
slow down|속도를 늦추다;speed up|속도를 내다;mess up|망치다;shut up|입 다물다;sign up|가입하다, 신청하다;
blow up|폭발하다, 화내다;back up|뒷받침하다, 백업하다;fit in|어울리다;freak out|기겁하다;
`;
  // 굳은 표현(동사 변화 없이 그대로 찾음)
  const IDIOMS = `
a lot of|많은;lots of|많은;kind of|약간, 일종의;sort of|약간, 어느 정도;a bit|조금;a little bit|아주 조금;
you know|있잖아 (말 사이 연결);i mean|내 말은;by the way|그런데;at least|적어도;at all|전혀;at first|처음에는;
as well|또한;as well as|~뿐만 아니라;in fact|사실;of course|물론;after all|결국;all of a sudden|갑자기;
for example|예를 들어;such as|~와 같은;instead of|~ 대신에;because of|~ 때문에;thanks to|~ 덕분에;
in order to|~하기 위해;so that|~하도록;even though|비록 ~지만;even if|설령 ~라도;as long as|~하는 한;as soon as|~하자마자;
no matter what|무슨 일이 있어도;no way|말도 안 돼;the thing is|문제는, 중요한 건;to be honest|솔직히;
on the other hand|반면에;in the end|결국;at the end of the day|결국에는;once in a while|가끔;
make a difference|차이를 만들다;take a look|한번 보다;have a look|한번 보다;pay attention|주의를 기울이다;
it's up to you|너한테 달렸어;up to|~까지, ~에 달린;what's up|무슨 일이야, 안녕;how come|어째서;
right now|지금 당장;right away|즉시;for sure|확실히;so far|지금까지;each other|서로;one another|서로;
keep in mind|명심하다;get the hang of|요령을 익히다;give it a try|한번 해 보다;it depends|상황에 따라 달라;
`;
  const IRR = {get:'got gotten getting gets',go:'went gone going goes',come:'came coming comes',take:'took taken taking takes',
    make:'made making makes',put:'putting puts',give:'gave given giving gives',find:'found finding finds',run:'ran running runs',
    set:'setting sets',show:'showed shown showing shows',grow:'grew grown growing grows',break:'broke broken breaking breaks',
    bring:'brought bringing brings',catch:'caught catching catches',hang:'hung hanging hangs',hold:'held holding holds',
    fall:'fell fallen falling falls',let:'letting lets',stand:'stood standing stands',think:'thought thinking thinks',
    throw:'threw thrown throwing throws',wake:'woke woken waking wakes',write:'wrote written writing writes',cut:'cutting cuts',
    deal:'dealt dealing deals',pay:'paid paying pays',keep:'kept keeping keeps',blow:'blew blown blowing blows',fit:'fitting fits',
    shut:'shutting shuts',sign:'signed signing signs',check:'checked checking checks',freak:'freaked freaking freaks',
    stop:'stopped stopping stops',mess:'messed messing messes',pass:'passed passing passes',carry:'carried carrying carries',
    try:'tried trying tries',rely:'relied relying relies',figure:'figured figuring figures',calm:'calmed calming calms',
    wrap:'wrapped wrapping wraps',back:'backed backing backs',warm:'warmed warming warms'};
  const forms = v => {
    if (IRR[v]) return [v, ...IRR[v].split(' ')];
    const e = v.endsWith('e');
    return [v, v + 's', e ? v + 'd' : v + 'ed', e ? v.slice(0, -1) + 'ing' : v + 'ing'];
  };
  const parseList = s => s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [k, m] = x.split('|'); return {k: k.trim(), m: m.trim()}; });
  const PVS = parseList(PV).map(p => { const w = p.k.split(' '); return {...p, verb: w[0], parts: w.slice(1), forms: new Set(forms(w[0]))}; })
    .sort((a, b) => b.parts.length - a.parts.length);
  const IDS = parseList(IDIOMS).sort((a, b) => b.k.length - a.k.length);

  // ---------- 문법 패턴 ----------
  const PP = '(?:\\w+ed|been|done|gone|seen|had|made|got|gotten|taken|given|known|said|told|found|thought|come|become|heard|left|felt|kept|brought|bought|written|spoken|eaten|forgotten|chosen|begun|grown|shown|run|put|set|met|lost|won|built|sent|spent|understood|stood|held|paid|read|driven|broken|fallen|caught|taught)';
  const GR = [
    [`\\b(have|has|'ve|haven't|hasn't)\\s+(\\w+\\s+)?${PP}\\b`, '현재완료 (have + p.p.)', '과거에 시작해 지금까지 이어지거나, 경험·완료를 말할 때. "~해 왔다, ~해 본 적 있다"'],
    [`\\bhad\\s+(\\w+\\s+)?${PP}\\b`, '과거완료 (had + p.p.)', '과거의 어느 시점보다 더 이전에 일어난 일'],
    [`\\b(have|has|'ve)\\s+been\\s+\\w+ing\\b`, '현재완료진행', '지금까지 계속 ~해 오고 있다'],
    [`\\b(should|could|would|might|must)\\s+(have|'ve)\\s+${PP}`, '조동사 + have p.p.', '과거에 대한 후회·추측. should have = ~했어야 했는데, could have = ~할 수도 있었는데, must have = ~했음이 틀림없다'],
    ['\\bused to\\s+\\w+', 'used to + 동사원형', '예전에는 ~하곤 했다 (지금은 아님)'],
    ['\\b(be|am|is|are|was|were|get|got|getting)\\s+used to\\b', 'be/get used to + -ing', '~에 익숙하다/익숙해지다 (뒤에 명사나 -ing)'],
    ['\\b(am|is|are|was|were|\'m|\'re|\'s)\\s+going to\\b|\\bgonna\\b', 'be going to', '~할 예정이다 (이미 정한 계획·확실한 예측)'],
    ['\\b(am|is|are|was|were|\'m|\'re|\'s)\\s+supposed to\\b', 'be supposed to', '~하기로 되어 있다, ~해야 한다'],
    ['\\b(am|is|are|was|were|\'m|\'re|\'s)\\s+about to\\b', 'be about to', '막 ~하려던 참이다'],
    ['\\b(have|has|had)\\s+to\\b|\\bgotta\\b|\\bhave got to\\b', 'have to / have got to', '~해야 한다 (의무)'],
    ['\\bhad better\\b|\\b\\w+\'d better\\b', 'had better', '~하는 게 좋을 거야 (경고 느낌)'],
    ['\\bwould rather\\b|\\b\\w+\'d rather\\b', 'would rather', '차라리 ~하겠다'],
    ['\\bwould like\\b|\\b\\w+\'d like\\b|\\bwould love\\b', 'would like to', '~하고 싶다 (want의 공손한 말)'],
    ['\\bif\\b[^.?!]*\\b(would|could|might|\'d)\\b', '가정법 (if ~, would ...)', '사실과 다른 상황을 가정할 때. "만약 ~라면 ~할 텐데"'],
    ['\\bif\\b[^.?!]*\\b(will|\'ll)\\b', '조건문 (if + 현재, will)', '실제로 일어날 수 있는 조건. if절은 현재시제를 쓴다'],
    ['\\b(wish|if only)\\b', 'I wish 가정', '바라지만 현실이 아닌 일. "~라면 좋을 텐데"'],
    [`\\b(am|is|are|was|were|be|been|being|get|got|gets)\\s+(\\w+ly\\s+)?${PP}\\b`, '수동태 (be + p.p.)', '주어가 "~되다, ~당하다". 행동한 사람보다 결과가 중요할 때'],
    ['\\b(more|less)\\s+\\w+\\s+than\\b|\\b\\w+er\\s+than\\b', '비교급 (~er than)', '~보다 더 ~한'],
    ['\\bthe\\s+(most|least)\\s+\\w+|\\bthe\\s+\\w+est\\b', '최상급 (the most / -est)', '가장 ~한'],
    ['\\bthe\\s+\\w+er\\b[^.?!]*,?\\s*the\\s+\\w+er\\b|\\bthe more\\b[^.?!]*\\bthe more\\b', 'the 비교급, the 비교급', '~할수록 더 ~하다'],
    ['\\bso\\s+\\w+\\s+that\\b|\\bsuch\\s+(a\\s+)?\\w+\\s+\\w*\\s*that\\b', 'so ~ that', '너무 ~해서 ~하다'],
    ['\\btoo\\s+\\w+\\s+to\\b', 'too ~ to', '너무 ~해서 ~할 수 없다'],
    ['\\b\\w+\\s+enough\\s+to\\b', '~ enough to', '~할 만큼 충분히 ~한'],
    ['\\b(it\'s|it is|it was)\\s+\\w+\\s+(for\\s+\\w+\\s+)?to\\b', 'It is ~ to ...', '가주어 it. "...하는 것은 ~하다"'],
    ['\\b(let|make|made|makes|have|had|help|helps|helped)\\s+(me|you|him|her|us|them|it)\\s+(?!to\\b|a\\b|the\\b)\\w+\\b', '사역동사 (let/make/have + 목적어 + 동사원형)', '누가 ~하게 하다 / 시키다 / 허락하다'],
    ['\\blet\'s\\b|\\blet us\\b', "Let's", '~하자 (제안)'],
    ['\\b(there\'s|there is|there are|there was|there were)\\b', 'There is/are', '~이 있다 (존재)'],
    [',\\s*(isn\'t|aren\'t|wasn\'t|weren\'t|don\'t|doesn\'t|didn\'t|won\'t|can\'t|is|are|do|does|did|will|can)\\s+(it|you|he|she|they|we|i|there)\\s*\\?', '부가의문문', '"그렇지?, 그렇지 않아?" 하고 확인할 때'],
    ['\\b(what|how|where|why|when|who|whether|if)\\s+(i|you|he|she|it|we|they)\\s+(am|is|are|was|were|do|did|can|could|should|will|would|\'m|\'re|\\w+s|\\w+ed)\\b', '간접의문문 (의문사 + 주어 + 동사)', '문장 안에 들어간 질문. 순서가 "주어 + 동사"가 된다'],
    ['\\b\\w+\\s+(who|which|whose|whom)\\b', '관계대명사 (who / which)', '앞 명사를 뒤에서 설명한다'],
    ['\\bwhat\\s+(i|you|he|she|we|they)\\s+\\w+', '관계대명사 what', '"~하는 것". what = the thing that'],
    ['\\b(start|started|keep|kept|stop|stopped|enjoy|enjoyed|finish|finished|mind|avoid|quit)\\s+\\w+ing\\b', '동명사를 목적어로 쓰는 동사', 'enjoy/keep/stop/finish + -ing'],
    ['\\b(want|wanted|need|needed|decide|decided|hope|hoped|plan|planned|try|tried|learn|learned)\\s+to\\s+\\w+', 'to부정사를 목적어로 쓰는 동사', 'want/need/decide/try + to 동사원형'],
    ['\\b(can|could|may|might|must|should|would|will)\\s+be\\s+\\w+ing\\b', '조동사 + be -ing', '~하고 있을 것이다 / ~하고 있을지도'],
    ['\\b(am|is|are|was|were|\'m|\'re|\'s)\\s+\\w+ing\\b', '진행형 (be + -ing)', '지금(그때) ~하고 있는 중 / 가까운 미래 계획'],
  ];
  const GRS = GR.map(([r, k, m]) => ({re: new RegExp(r, 'i'), k, m}));

  // ---------- 소리 포인트 ----------
  const SOUND = [
    ['\\bwant to\\b|\\bwanna\\b', 'want to → 워너 (wanna)', 't가 빠지고 to가 약해져 "워너"'],
    ['\\bgoing to\\b(?!\\s+(the|a|an|my|your|his|her|our|their|school|work|bed|church)\\b)|\\bgonna\\b', 'going to → 거너 (gonna)', '미래를 말할 때 "거너"로 줄여 말한다'],
    ['\\bgot to\\b|\\bgotta\\b', 'got to → 가러 (gotta)', '"가러"처럼'],
    ['\\bhave to\\b', 'have to → 해프터', 'v가 f처럼 바뀌어 "해프터"'],
    ['\\bhas to\\b', 'has to → 해스터', 's가 무성음으로'],
    ['\\bkind of\\b|\\bkinda\\b', 'kind of → 카인더 (kinda)', 'd와 of가 붙어 "카인더"'],
    ['\\bsort of\\b', 'sort of → 소러브', 't가 ㄹ처럼'],
    ['\\blot of\\b', 'a lot of → 얼라러브', 't가 ㄹ처럼, of는 약하게'],
    ['\\bout of\\b', 'out of → 아우러브 (outta)', 't가 ㄹ처럼'],
    ['\\blet me\\b|\\blemme\\b', 'let me → 레미 (lemme)', 't가 사라진다'],
    ['\\bgive me\\b|\\bgimme\\b', 'give me → 기미 (gimme)', 'v가 사라진다'],
    ['\\bdid you\\b', 'did you → 디쥬', 'd + y가 만나 "쥬"'],
    ['\\bwould you\\b|\\bcould you\\b|\\bshould you\\b', '~d you → ~쥬', 'd + y가 만나 "우쥬, 쿠쥬"'],
    ['\\b(don\'t|won\'t|can\'t|didn\'t) you\\b', "~n't you → ~츄", 't + y가 만나 "돈츄, 원츄"'],
    ['\\b(what|that|but|get|got|let|meet|about) you\\b', 't you → 츄', 't + y가 만나 "와츄, 댓츄"'],
    ['\\bwhat are you\\b|\\bwhatcha\\b', 'what are you → 와러유 / 와챠', '빠르면 "와챠"'],
    ['\\b(should|could|would|must|might)\\s+have\\b|\\b(should|could|would|must|might)\'ve\\b', '~ have → 슈럽 / 쿠럽 (shoulda)', 'have가 거의 "어"로 약해진다'],
    ['\\b(and)\\b', 'and → 은 / 앤', '문장 속 and는 아주 약하게 "은"'],
    ['\\b(to)\\s+(the|a|be|do|go|get|see|make|have)\\b', 'to → 터', '기능어 to는 약하게 "터"'],
    ['\\b(\\w+)\'(ll|re|ve|d|s|m)\\b', '축약 발음', "'ll, 're, 've, 'd는 거의 들리지 않을 만큼 짧게"],
  ];
  const SOUNDS = SOUND.map(([r, k, m]) => ({re: new RegExp(r, 'i'), k, m}));

  // ---------- 자주 쓰는 쉬운 단어 (이 목록에 없는 단어를 "확인할 단어"로) ----------
  const COMMON = new Set(`the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is are was were been am has had did does doing done said says got gone went made very really thing things lot much many more right here why where let let's yeah yes okay ok oh hey hi hello please thank thanks sorry something anything nothing everything someone anyone everyone maybe actually little big long great old own same few last next never always often sometimes still again around down off too each another every through before while should must might may shall need feel try leave call keep put mean seem help talk turn start show hear play run move live believe bring happen write sit stand lose pay meet include continue set learn change lead understand watch follow stop create speak read allow add spend grow open walk win offer remember love consider appear buy wait serve die send expect build stay fall cut reach kill remain suggest raise pass sell require report decide pull guy guys man woman child children kid kids friend family home house school life world hand part place case week company system program question government number night point room mother father water money story fact month lot study book eye job word business issue side kind head service end member law car city name president team minute idea body information back parent face others level office door health person art war history party result morning reason research girl boy moment air teacher force education food foot feet today tomorrow yesterday tonight always also already almost enough quite rather though although however yet once since until unless whether both either neither such own able sure true real better best worse worst bad nice happy sad hard easy high low small large young early late full free important different possible whole clear human local social public certain sure ready fine cool awesome amazing pretty super totally probably definitely exactly basically literally honestly kind sort way ways stuff mom dad baby love like likes liked going gonna wanna gotta cause because cuz thing yeah um uh hmm wow let me myself yourself himself herself itself ourselves themselves mine yours ours theirs this that these those here there where when what who whom whose which how why than then via per into onto upon about above below under between among against without within during toward towards across behind beyond near far inside outside along throughout one two three four five six seven eight nine ten hundred thousand million first second third half number numbers class video videos today's channel subscribe watch watching`.split(/\s+/));
  Object.values(IRR).forEach(v => v.split(' ').forEach(w => COMMON.add(w)));
  PP.slice(3, -1).split('|').forEach(w => COMMON.add(w));
  'plan plans soon done open close begin began ask asked tell told find found feel felt hope keep kept money sure maybe though'.split(' ').forEach(w => COMMON.add(w));
  const stem = w => [w, w.replace(/'s$/, ''), w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ed$/, ''), w.replace(/ed$/, 'e'), w.replace(/d$/, ''),
    w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/ly$/, ''), w.replace(/ies$/, 'y'), w.replace(/ied$/, 'y'), w.replace(/(.)\1ing$/, '$1'), w.replace(/(.)\1ed$/, '$1'), w.replace(/er$/, ''), w.replace(/est$/, '')];

  function analyze(text) {
    const norm = ' ' + text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"') + ' ';
    const low = norm.toLowerCase();
    const toks = low.match(/[a-z]+(?:'[a-z]+)?/g) || [];
    const out = {sound: [], phrase: [], grammar: [], word: []};
    const used = new Set();

    // 구동사: 동사 변화형 + (목적어 0~2개) + 소사
    for (const p of PVS) {
      for (let i = 0; i < toks.length; i++) {
        if (!p.forms.has(toks[i])) continue;
        let ok = false, at = -1;
        for (let gap = 1; gap <= 3 && !ok; gap++) {
          if (p.parts.every((pt, j) => toks[i + gap + j] === pt)) { ok = true; at = i + gap; }
          if (p.parts.length > 1) break;   // 3단어 구동사는 붙어 있어야 함
        }
        if (ok && !used.has(p.k)) {
          const between = toks.slice(i, at + p.parts.length).join(' ');
          out.phrase.push({k: p.k, m: p.m, hit: between});
          used.add(p.k); p.parts.forEach(pt => used.add(p.verb + ' ' + pt));
          for (let j = i; j < at + p.parts.length; j++) used.add('#' + j);
        }
      }
    }
    // 겹치는 짧은 구동사 정리 (catch up with 가 있으면 catch up 은 뺌)
    out.phrase = out.phrase.filter(a => !out.phrase.some(b => b !== a && b.k.startsWith(a.k + ' ')));
    for (const id of IDS) {
      if (new RegExp('\\b' + id.k + '\\b').test(low) && !out.phrase.some(p => p.k.includes(id.k))) {
        out.phrase.push({k: id.k, m: id.m, hit: id.k});
        id.k.split(' ').forEach(w => toks.forEach((t, j) => { if (t === w) used.add('#' + j); }));
      }
    }
    for (const g of GRS) { const m = low.match(g.re); if (m) out.grammar.push({k: g.k, m: g.m, hit: m[0].trim()}); }
    // 더 구체적인 패턴이 잡히면 겹치는 일반 패턴은 뺀다
    const has = k => out.grammar.some(g => g.k.startsWith(k));
    const drop = [];
    if (has('현재완료진행') || has('조동사 + have') || has('과거완료')) drop.push('현재완료 (', '진행형');
    if (has('be/get used to')) drop.push('used to + 동사원형', '진행형', '수동태');
    if (has('현재완료진행')) drop.push('진행형');
    if (has('조동사 + be')) drop.push('진행형');
    if (has('be going to') || has('be supposed') || has('be about')) drop.push('진행형');
    out.grammar = out.grammar.filter(g => !drop.some(d => g.k.startsWith(d)));
    for (const s of SOUNDS) { const m = low.match(s.re); if (m) out.sound.push({k: s.k, m: s.m, hit: m[0].trim()}); }

    // 플랩 T: 모음 사이 t → ㄹ
    const flap = (low.match(/\b\w*[aeiou]tt?(?:er|y|le|ing|ed|en|ow)\b/g) || []).filter(w => !/^(at|it|to)/.test(w) || w.length > 4);
    const cross = low.match(/\b\w*[aeiou]t\s+(?:a|an|it|is|i|on|of|up|out|all|in|and|again|about|if|everyone)\b/g) || [];
    const flaps = [...new Set([...flap, ...cross].map(s => s.trim()))].slice(0, 4);
    if (flaps.length) out.sound.push({k: 'T가 ㄹ처럼 (플랩 T)', m: '모음 사이의 t는 부드러운 ㄹ 소리로: ' + flaps.join(', '), hit: flaps.join(', ')});
    // 연음: 자음으로 끝나는 단어 + 모음으로 시작하는 단어
    const link = [];
    const words = norm.match(/[A-Za-z']+/g) || [];
    for (let i = 0; i < words.length - 1 && link.length < 4; i++) {
      const a = words[i].toLowerCase(), b = words[i + 1].toLowerCase();
      if (/[bcdfgklmnprsvxz]$/.test(a) && !/e$/.test(a) && /^[aeiou]/.test(b) && !flaps.some(f => f.includes(a + ' ' + b))) link.push(words[i] + ' ' + words[i + 1]);
    }
    if (link.length) out.sound.push({k: '연음 (자음 + 모음 이어 읽기)', m: '앞 단어 끝 자음을 뒤 단어에 붙여 한 단어처럼: ' + link.join(', '), hit: link.join(', ')});

    // 확인할 단어
    const seen = new Set();
    toks.forEach((w, i) => {
      if (w.length < 4 || used.has('#' + i) || seen.has(w) || /'/.test(w)) return;
      if (stem(w).some(s => COMMON.has(s))) return;
      seen.add(w); out.word.push({k: w, m: '', hit: w});
    });
    out.word = out.word.slice(0, 8);
    return out;
  }
  window.ShadowAnalyze = analyze;
})();
