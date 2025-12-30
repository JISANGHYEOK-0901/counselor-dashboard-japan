import * as XLSX from 'xlsx';

// ==========================================
// 1. 설정값 및 헬퍼 함수
// ==========================================

export const AD_CYCLES = {
  '그린': { '전화': { '메인': 4, '타로': 4, '사주': 2, '신점': 3, '영감영시': 3 }, '채팅': { '메인': 2, '타로': 2, '사주': 1, '신점': 1, '영감영시': 1 } },
  '퍼플': { '전화': { '메인': 6, '타로': 6, '사주': 2, '신점': 5, '영감영시': 5 }, '채팅': { '메인': 2, '타로': 2, '사주': 1, '신점': 1, '영감영시': 1 } },
  'PVJ': { '전화': { '메인': 6, '타로': 6, '사주': 2, '신점': 5, '영감영시': 5 }, '채팅': { '메인': 2, '타로': 2, '사주': 1, '신점': 1, '영감영시': 1 } }
};

const normalize = (val) => String(val || '').replace(/\s+/g, '').trim();

const parseNum = (val) => {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return val;
  return parseFloat(String(val).replace(/[^0-9.-]/g, '')) || 0;
};

const parseTime = (val) => {
  if (!val) return 0;
  if (typeof val === 'number') return Math.round(val * 24 * 60 * 60);
  
  const str = String(val).trim();
  if (!str) return 0;
  const cleanStr = str.replace(/\s/g, ''); 

  if (cleanStr.includes(':')) {
    const parts = cleanStr.split(':').map(part => parseFloat(part) || 0);
    let totalSeconds = 0;
    if (parts.length === 3) totalSeconds = (parts[0] * 3600) + (parts[1] * 60) + parts[2];
    else if (parts.length === 2) totalSeconds = (parts[0] * 3600) + (parts[1] * 60);
    return totalSeconds;
  }

  const h = cleanStr.match(/(\d+)시간/);
  const m = cleanStr.match(/(\d+)분/);
  const s = cleanStr.match(/(\d+)초/);
  
  if (h || m || s) {
      let totalSeconds = 0;
      if (h) totalSeconds += parseInt(h[1]) * 3600;
      if (m) totalSeconds += parseInt(m[1]) * 60;
      if (s) totalSeconds += parseInt(s[1]);
      return totalSeconds;
  }
  
  const rawNum = parseNum(cleanStr);
  if (rawNum > 0) return rawNum * 60;
  return 0;
};

const findVal = (row, ...candidates) => {
  if (!row) return undefined;
  const keys = Object.keys(row);
  for (const c of candidates) {
      const target = c.replace(/\s+/g, '').toLowerCase();
      const foundKey = keys.find(k => k.replace(/\s+/g, '').toLowerCase().includes(target));
      if (foundKey) return row[foundKey];
  }
  return undefined;
};

// [복구] 요청하신 회사 양식 코드 원본 적용
export const analyzeReasonAndGoal = (timeRate, revRate, hasCur, hasPrev, curTimeSeconds) => {
  const noChangeThreshold = 0.07; 
  const THIRTY_HOURS_SEC = 30 * 60 * 60; 
  let reason = '-', goal = '';

  if (!hasCur && hasPrev) { reason = '블라인드 상담사'; goal = '-'; }
  else if (hasCur && !hasPrev) { reason = '신규 상담사'; goal = '플랫폼에 대한 이해 필요, 본인의 규칙적인 접속시간 설정 및 포스팅 작성, 공지사항 안내를 통한 고객확보 필요'; }
  else if (hasCur && curTimeSeconds < THIRTY_HOURS_SEC) { reason = '접속은 하였으나 접속시간 매우부족'; goal = '접속시간 증가 필요, 규칙적인 접속시간 유지 및 단골 확보하여 매출 높일 수 있도록 목표설정'; }
  else if (Math.abs(timeRate) <= noChangeThreshold && Math.abs(revRate) <= noChangeThreshold) { reason = '접속시간과 상담료 큰 차이없음'; goal = '본인의 규칙적인 접속시간을 고정하고 공지하며, 고객 1:1문의, 후기 답변등으로 단골 확보하여 매출 높일 수 있도록 목표 설정'; }
  else if (Math.abs(timeRate) <= noChangeThreshold && revRate > 0) { reason = '접속시간 큰 차이 없으나 매출 증가'; goal = '지금과 같이 규칙적인 접속시간 유지 및 단골 확보하여 매출 높일 수 있도록 목표 설정 및 단계 상승을 위해 노력 필요'; }
  else if (Math.abs(timeRate) <= noChangeThreshold && revRate < 0) { reason = '접속시간 큰 차이없으나 매출 하락'; goal = '접속시간은 유지하며 후기 작성, 부재중 관리하며 단골을 늘일 수 있도록 목표설정'; }
  else if (Math.abs(revRate) <= noChangeThreshold && timeRate < 0) { reason = '접속시간 하락하였으나 매출 큰 차이 없음'; goal = '상담 인입이 줄어드는 추세로 본인의 규칙적인 접속시간 설정 및 포스팅 작성, 공지사항 안내를 통한 단골확보 필요'; }
  else if (revRate > 0 && timeRate > 0) { reason = '접속시간 증가로 인한 매출 증가'; goal = '지금과 같이 규칙적인 접속시간 유지 및 단골 확보하여 매출 높일 수 있도록 목표 설정'; }
  else if (revRate > 0 && timeRate < 0) { reason = '접속시간 하락하였으나 매출 증가'; goal = '접속시간 증가 필요, 규칙적인 접속시간 유지 및 단골 확보하여 매출 높일 수 있도록 목표 설정'; }
  else if (revRate < 0 && timeRate > 0) { reason = '접속시간 증가하였으나 매출 하락'; goal = '지속 접속하기보단 본인만의 규칙적인 접속시간 설정 및 공지가 필요하며 서비스 공지글 업데이트, 포스팅 작성 등을 통한 고객확보 필요'; }
  else if (revRate < 0 && timeRate < 0) { reason = '접속시간 하락으로 인한 매출하락'; goal = '접속시간 증가 필요, 서비스 공지글 업데이트, 포스팅 작성 등을 통한 고객확보 필요.'; }
  return { reason, goal };
};

// ==========================================
// 2. 메인 처리 함수들
// ==========================================

export const aggregateData = (rawData) => {
    if (!Array.isArray(rawData)) return [];
    const map = {};
    let lastMeta = { nick: '', realName: '', category: '-', levelCat: '-', levelVal: '', phone: '' };
    
    const cleanStr = (val) => String(val || '').trim();
    const normalizeLevel = (val) => String(val || '').replace(/\s+/g, '').trim();

    rawData.forEach((row, idx) => {
        let nick = normalize(findVal(row, '닉네임'));
        if (!nick) nick = lastMeta.nick; else lastMeta.nick = nick;
        if (!nick) return; 

        let realName = normalize(findVal(row, '이름', '실명'));
        if (!realName && nick === lastMeta.nick) realName = lastMeta.realName; else lastMeta.realName = realName;

        let category, rawLevelCat, levelVal;

        if (row['구분']) {
            rawLevelCat = cleanStr(row['구분']); 
            category = cleanStr(row['카테고리']); 
            levelVal = cleanStr(row['단계']);
        } else {
            category = cleanStr(findVal(row, '카테고리', '상담분야'));
            rawLevelCat = row['단계'] || findVal(row, '등급분류', '등급');
            levelVal = row['단계_1'] || findVal(row, '상세단계', '레벨');
        }

        if (!category && nick === lastMeta.nick) category = lastMeta.category; else lastMeta.category = category;
        
        let levelCat = normalizeLevel(rawLevelCat);
        if (!levelCat && nick === lastMeta.nick) levelCat = lastMeta.levelCat; else lastMeta.levelCat = levelCat;
        
        if (!levelVal && nick === lastMeta.nick) levelVal = lastMeta.levelVal; else lastMeta.levelVal = levelVal;

        let phone = findVal(row, '직통전화', '전화번호', '연락처');
        if (!phone && nick === lastMeta.nick) phone = lastMeta.phone; else lastMeta.phone = phone;

        let memo = findVal(row, '메모', '비고', '특이사항');

        if (!map[nick]) {
            map[nick] = {
                nick, realName: realName || nick, category: category || '-', levelCat: levelCat || '-', levelVal: levelVal,
                phone: phone || '', services: '', curRev: 0, curTime: 0, curSettleTime: 0, 
                curMissed: 0, reviews: 0, answers: 0, satisfaction: 0,
                coinTotal: 0, coinSuccess: 0, coinFail: 0, phoneTotal: 0, phoneSuccess: 0, phoneFail: 0,
                memo: memo || ''
            };
        }

        const entry = map[nick];
        if (memo && !entry.memo.includes(memo)) entry.memo += ` ${memo}`;

        const rowKeys = Object.keys(row);
        let revKey = rowKeys.find(k => { const n = k.replace(/\s+/g, ''); return n.includes('전체정산') && n.includes('금액'); });
        entry.curRev += parseNum(revKey ? row[revKey] : findVal(row, '전체정산금액', '총매출')); 
        
        entry.curTime += parseTime(findVal(row, '접속시간'));

        let settleTimeKey = rowKeys.find(k => { const n = k.replace(/\s+/g, ''); return n.includes('전체정산') && n.includes('초단위'); });
        entry.curSettleTime += parseTime(settleTimeKey ? row[settleTimeKey] : findVal(row, '전체정산시간'));

        const cf = parseNum(findVal(row, '코인콜수실패', '코인콜수 실패'));
        const cs = parseNum(findVal(row, '코인콜수성공', '코인콜수 성공'));
        const pf = parseNum(findVal(row, '060콜수실패', '060콜수 실패'));
        const ps = parseNum(findVal(row, '060콜수성공', '060콜수 성공'));
        
        entry.coinFail += cf; entry.coinSuccess += cs; entry.coinTotal += (cf + cs);
        entry.phoneFail += pf; entry.phoneSuccess += ps; entry.phoneTotal += (pf + ps);
        entry.curMissed += (cf + pf);
        
        entry.reviews += parseNum(findVal(row, '후기수'));
        entry.answers += parseNum(findVal(row, '답변수'));
        
        const sat = parseNum(findVal(row, '만족도', '평점'));
        if (sat > entry.satisfaction) entry.satisfaction = sat;
    });

    return Object.values(map).map(row => {
        row.unanswered = Math.max(0, row.reviews - row.answers);
        let ln = parseInt(String(row.levelVal || '').replace(/[^0-9]/g, '')) || 0;
        
        if (row.levelCat.includes('그린')) row.levelCat = '그린';
        else if (row.levelCat.includes('퍼플')) row.levelCat = '퍼플';

        row.levelStr = ln > 0 ? `${ln}단계` : (row.levelVal || '0단계');
        row.levelNum = ln;
        return row;
    });
};

export const readData = (input, type = 'file') => {
  return new Promise((resolve, reject) => {
    const processWorkbook = (wb) => {
      const ws = wb.Sheets[wb.SheetNames[0]];
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      let headerRowIndex = -1;
      
      for (let i = 0; i < Math.min(aoa.length, 100); i++) {
        const row = aoa[i];
        if (Array.isArray(row)) {
          const rowStr = row.map(cell => String(cell || '')).join('').replace(/\s+/g, '');
          if (rowStr.includes('닉네임') || rowStr.includes('이름')) { headerRowIndex = i; break; }
        }
      }
      if (headerRowIndex === -1) throw new Error("헤더(닉네임/이름)를 찾을 수 없습니다.");
      
      const rawHeaders = aoa[headerRowIndex];
      const uniqueHeaders = [];
      const headerCount = {};
      
      rawHeaders.forEach((h) => {
          let headerName = (h && typeof h === 'string') ? h.trim() : '';
          if (!headerName) { uniqueHeaders.push(`__EMPTY_${uniqueHeaders.length}`); return; }
          if (headerCount[headerName] === undefined) { headerCount[headerName] = 0; uniqueHeaders.push(headerName); } 
          else { headerCount[headerName]++; uniqueHeaders.push(`${headerName}_${headerCount[headerName]}`); }
      });
      
      const rawData = [];
      for (let i = headerRowIndex + 1; i < aoa.length; i++) {
        const row = aoa[i];
        const obj = {};
        let hasData = false;
        uniqueHeaders.forEach((headerName, colIndex) => {
          if (!headerName.startsWith('__EMPTY')) {
            const val = row[colIndex];
            obj[headerName] = val;
            if (val !== undefined && val !== '' && val !== null) hasData = true;
          }
        });
        if (hasData) rawData.push(obj);
      }
      return rawData;
    };

    if (type === 'paste') { 
        try { const wb = XLSX.read(input, { type: 'string' }); resolve(processWorkbook(wb)); } 
        catch (err) { reject(err); } 
    } else { 
        const reader = new FileReader(); 
        reader.readAsArrayBuffer(input); 
        reader.onload = (e) => { 
            try { const wb = XLSX.read(e.target.result, { type: 'array' }); resolve(processWorkbook(wb)); } 
            catch (err) { reject(err); } 
        }; 
        reader.onerror = (err) => reject(err); 
    }
  });
};

export const processWeeklyAnalysis = (currentRaw, pastRaw = []) => {
  const currentData = aggregateData(currentRaw || []);
  const pastData = aggregateData(pastRaw || []);
  
  const pastByRealName = {};
  const pastByNick = {};
  pastData.forEach(row => {
    if (row.realName) pastByRealName[row.realName] = row;
    if (row.nick) pastByNick[row.nick] = row;
  });

  let results = currentData.map(row => {
    const { nick, realName, category, levelCat, levelStr, levelNum, phone, curRev, curTime, curSettleTime, curMissed, unanswered } = row;
    let prevRow = null;
    let remarks = [];
    let isNew = false;

    if (realName && pastByRealName[realName]) { prevRow = pastByRealName[realName]; if (prevRow.nick !== nick) remarks.push(`활동명변경`); } 
    else if (pastByNick[nick]) { prevRow = pastByNick[nick]; } 
    else { isNew = true; remarks.push(`신규`); }

    const prevRev = prevRow ? prevRow.curRev : 0;
    const prevTime = prevRow ? prevRow.curTime : 0;
    const revDelta = curRev - prevRev;
    const timeDelta = curTime - prevTime;
    const calcRate = (c, p) => p === 0 ? (c > 0 ? 1 : 0) : ((c - p) / p);
    const revRate = prevRow ? calcRate(curRev, prevRev) : 0;
    const timeRate = prevRow ? calcRate(curTime, prevTime) : 0;
    const analysis = analyzeReasonAndGoal(timeRate, revRate, true, !!prevRow, curTime);
    if (isNew) { analysis.reason = '신규'; }

    const issues = [];
    if (prevRow && (prevTime - curTime >= 20 * 60)) issues.push('A');
    if (prevRow && prevRev > 0 && ((prevRev - curRev) / prevRev >= 0.1)) issues.push('B');
    if (curMissed >= 10) issues.push('C');
    if (unanswered >= 5) issues.push('D');

    const adEligibleTypes = [];
    const cycleConfig = AD_CYCLES[levelCat];

    if (cycleConfig && levelNum >= 1) {
        let catKey = '기타';
        if (category.includes('타로') || category.includes('タロット')) catKey = '타로';
        else if (category.includes('사주') || category.includes('四柱推命')) catKey = '사주';
        else if (category.includes('신점')) catKey = '신점';
        else if (category.includes('영감영시') || category.includes('霊感霊視')) catKey = '영감영시';

        if (catKey !== '기타') {
            adEligibleTypes.push(`전화(${catKey})`);
            adEligibleTypes.push(`채팅(${catKey})`);
            adEligibleTypes.push('채팅(메인)');
            
            let canPhoneMain = false;
            const settleHours = curSettleTime / 3600; 
            
            const isHighTier = levelCat.includes('퍼플') || levelCat.includes('PVJ');
            const limit = isHighTier ? 50 : 30;

            if (levelNum >= 3) { canPhoneMain = true; } 
            else if (levelNum >= 1) {
                if (settleHours >= limit) canPhoneMain = true;
            }
            if (canPhoneMain) adEligibleTypes.push('전화(메인)');
        }
    }

    return {
      nick, realName, category, levelCat, level: levelStr, levelNum,
      curRev, prevRev, revDelta, revRate, curTime, prevTime, timeDelta, timeRate,
      curSettleTime, unanswered, curMissed, reviews: row.reviews, answers: row.answers,
      satisfaction: row.satisfaction, coinTotal: row.coinTotal, coinSuccess: row.coinSuccess, coinFail: row.coinFail,
      phoneTotal: row.phoneTotal, phoneSuccess: row.phoneSuccess, phoneFail: row.phoneFail,
      memo: row.memo, remarks: remarks.join(', ') || '-', issues, adEligibleTypes,
      status: isNew ? 'new' : 'existing', reason: analysis.reason, goal: analysis.goal
    };
  }).filter(r => r !== null);

 const currentRealNames = new Set(results.map(r => r.realName));
  pastData.forEach(row => {
      const isRenamed = results.some(r => r.realName === row.realName);
      if (!currentRealNames.has(row.realName) && !isRenamed) {
          results.push({
              nick: row.nick, realName: row.realName, category: row.category, levelCat: row.levelCat, level: row.levelStr, levelNum: row.levelNum,
              curRev: 0, prevRev: row.curRev, revDelta: 0 - row.curRev, revRate: -1, curTime: 0, prevTime: row.curTime, timeDelta: 0 - row.curTime, timeRate: -1, curSettleTime: 0,
              unanswered: 0, curMissed: 0, remarks: '블라인드', issues: [], adEligibleTypes: [], status: 'blind',
              reviews: 0, answers: 0, satisfaction: 0, coinTotal:0, coinSuccess:0, coinFail:0, phoneTotal:0, phoneSuccess:0, phoneFail:0,
              memo: row.memo, reason: '블라인드', goal: '-'
          });
      }
  });
  return results;
};

export const processPerformanceReport = (currentRaw, pastRaw) => processWeeklyAnalysis(currentRaw, pastRaw);
export const processRevenueSummary = (thisMonthRaw, lastMonthRaw) => {
    const analyzedCurrent = processWeeklyAnalysis(thisMonthRaw, lastMonthRaw);
    const blindList = analyzedCurrent.filter(r => r.status === 'blind').map(r => ({ nick: r.nick, info: `블라인드(${r.category}_${r.realName})`, prevRev: r.prevRev }));
    const newList = analyzedCurrent.filter(r => r.status === 'new').map(r => ({ nick: r.nick, info: r.remarks, curRev: r.curRev }));
    const activeMembers = analyzedCurrent.filter(r => r.status !== 'blind');
    const totalRevThis = activeMembers.reduce((acc, r) => acc + r.curRev, 0);
    const lastMonthAgg = aggregateData(lastMonthRaw);
    const totalRevLast = lastMonthAgg.reduce((acc, r) => acc + r.curRev, 0);
    const growth = totalRevLast > 0 ? ((totalRevThis - totalRevLast) / totalRevLast) * 100 : 0;
    const existingCount = lastMonthAgg.length; 
    const newCount = analyzedCurrent.filter(r => r.status === 'new').length;
    const blindCount = blindList.length;
    return { totalRevThis, totalRevLast, growth, existingCount, newCount, blindCount, blindList, newList, analyzedCurrent };
};