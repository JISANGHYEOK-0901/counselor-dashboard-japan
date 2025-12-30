import React, { useState, useMemo, useEffect } from 'react';
import { Download, RefreshCw, Trash2, Info } from 'lucide-react';
import * as XLSX from 'xlsx'; // xlsx 라이브러리 직접 사용
import { generateSixMonthExcel } from '../utils/excelGenerator';
import UploadBox from './UploadBox';

// [헬퍼] 숫자 파싱 (문자열 '1,000' -> 숫자 1000)
const parseNum = (val) => {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    return parseFloat(String(val).replace(/[^0-9.-]/g, '')) || 0;
};

const SixMonthReport = ({ filesStore = { '1': Array(6).fill(null), '2': Array(6).fill(null) }, setFilesStore }) => {
    const [year, setYear] = useState(new Date().getFullYear());
    const [half, setHalf] = useState('1'); 
    const files = filesStore[half] || Array(6).fill(null);

    const [processedData, setProcessedData] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => { setProcessedData(null); }, [half]);

    const monthLabels = useMemo(() => {
        const startMonth = half === '1' ? 1 : 7;
        return Array.from({ length: 6 }, (_, i) => `${startMonth + i}월`);
    }, [half]);

    // [중요] 키 정규화 (특수문자/공백 제거)
    const normalizeKey = (str) => {
        if (!str) return '';
        return String(str).replace(/[^a-zA-Z0-9가-힣]/g, '').trim().toLowerCase();
    };

    const getIdentifier = (row) => {
        const real = normalizeKey(row['이름'] || row['실명']);
        const nick = normalizeKey(row['닉네임'] || row['활동명']);
        return real || nick; 
    };

    // =================================================================
    // [핵심 해결] 셀 병합(Merged Cells)을 풀어서 데이터를 꽉 채우는 함수
    // =================================================================
    const readExcelWithMergeHandling = (file) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array' });
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];

                    // 1. 병합된 셀(!merges) 정보를 확인하여 빈 칸 채우기
                    if (worksheet['!merges']) {
                        worksheet['!merges'].forEach((merge) => {
                            // 병합된 범위의 좌상단(Master) 값 찾기
                            const startRef = XLSX.utils.encode_cell({ c: merge.s.c, r: merge.s.r });
                            const masterVal = worksheet[startRef] ? worksheet[startRef].v : undefined;

                            // 범위 내의 모든 셀에 Master 값 복사
                            for (let R = merge.s.r; R <= merge.e.r; ++R) {
                                for (let C = merge.s.c; C <= merge.e.c; ++C) {
                                    const cellRef = XLSX.utils.encode_cell({ c: C, r: R });
                                    if (!worksheet[cellRef]) worksheet[cellRef] = { t: 's', v: masterVal }; // 셀 생성
                                    else if (worksheet[cellRef].v === undefined) worksheet[cellRef].v = masterVal; // 값 채우기
                                }
                            }
                        });
                    }

                    // 2. JSON 변환 (헤더 포함)
                    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
                    
                    // 3. 헤더 행 찾기 ('닉네임'이 있는 줄)
                    let headerIndex = -1;
                    for(let i=0; i<Math.min(jsonData.length, 20); i++) {
                        const rowStr = JSON.stringify(jsonData[i]);
                        if(rowStr.includes('닉네임') || rowStr.includes('이름')) {
                            headerIndex = i;
                            break;
                        }
                    }

                    if (headerIndex === -1) throw new Error("'닉네임' 열을 찾을 수 없습니다.");

                    // 4. 데이터 매핑 (배열 -> 객체)
                    const headers = jsonData[headerIndex];
                    const result = [];
                    for(let i=headerIndex+1; i<jsonData.length; i++) {
                        const row = jsonData[i];
                        const obj = {};
                        headers.forEach((h, colIdx) => {
                            if(h) obj[h.trim()] = row[colIdx];
                        });
                        // 유령 데이터 방지: 닉네임이 없으면 제외
                        if(obj['닉네임'] || obj['이름']) {
                            result.push(obj);
                        }
                    }
                    resolve(result);

                } catch (err) {
                    reject(err);
                }
            };
            reader.readAsArrayBuffer(file);
        });
    };

    const handleUpload = async (e, index) => {
        const file = e.target.files[0];
        if (!file) return;
        
        try {
            // [수정] 위에서 만든 병합 처리 로직 사용
            const rawData = await readExcelWithMergeHandling(file);
            const currentHalfFiles = [...files];
            currentHalfFiles[index] = { name: file.name, data: rawData };
            
            if (setFilesStore) {
                setFilesStore(prev => ({ ...prev, [half]: currentHalfFiles }));
            }
        } catch (err) {
            console.error(err);
            alert(`파일 읽기 실패: ${err.message}`);
        }
        e.target.value = null;
    };

    const handleReset = () => {
        if (confirm('현재 반기의 데이터를 초기화하시겠습니까?')) {
            if (setFilesStore) {
                setFilesStore(prev => ({ ...prev, [half]: Array(6).fill(null) }));
            }
            setProcessedData(null);
        }
    };

    const analyzeData = () => {
        const currentFiles = files;
        if (currentFiles.every(f => f === null)) return alert("분석할 파일이 없습니다.");

        // [기준] 최신 업로드 파일 인덱스 찾기
        let lastUploadedIndex = -1;
        for (let i = 5; i >= 0; i--) {
            if (currentFiles[i] !== null) {
                lastUploadedIndex = i;
                break;
            }
        }

        setIsProcessing(true);
        setTimeout(() => {
            const counselorMap = {};

            // 1. 데이터 통합
            currentFiles.forEach((fileObj, monthIdx) => {
                if (!fileObj) return; 

                // 로컬 aggregate 로직 (간소화)
                fileObj.data.forEach(row => {
                    const key = getIdentifier(row);
                    if (!key) return;

                    const nick = row['닉네임'] || row['활동명'] || '';
                    const realName = row['이름'] || row['실명'] || '';
                    const category = row['카테고리'] || row['분야'] || '-';
                    const levelCat = row['단계'] || row['등급'] || '-';
                    const levelStr = row['단계_1'] || row['상세단계'] || '-';
                    
                    // 매출 찾기 (여러가지 컬럼명 대응)
                    let curRev = 0;
                    const revKeys = Object.keys(row).filter(k => k.includes('전체정산') && k.includes('금액'));
                    if (revKeys.length > 0) curRev = parseNum(row[revKeys[0]]);
                    else curRev = parseNum(row['전체정산금액'] || row['총매출'] || 0);

                    if (!counselorMap[key]) {
                        counselorMap[key] = {
                            key,
                            realName,
                            currentNick: nick,
                            oldNicks: [],
                            category, levelCat, level: levelStr,
                            revenues: [null, null, null, null, null, null], // 초기값 null
                        };
                    }

                    const entry = counselorMap[key];

                    // 닉네임 변경 감지
                    const currentKey = normalizeKey(entry.currentNick);
                    const newKey = normalizeKey(nick);
                    if (currentKey && newKey && currentKey !== newKey) {
                        if (!entry.oldNicks.includes(entry.currentNick)) {
                            entry.oldNicks.push(entry.currentNick);
                        }
                        entry.currentNick = nick;
                    }

                    // 최신 정보 갱신
                    entry.category = category;
                    entry.levelCat = levelCat;
                    entry.level = levelStr;

                    // [데이터 입력] 해당 월 매출 기록
                    entry.revenues[monthIdx] = curRev;
                });
            });

            // 2. 결과 처리 및 블라인드 로직
            const result = Object.values(counselorMap).map(c => {
                const total = c.revenues.reduce((a, b) => a + (b || 0), 0);
                
                let firstActiveIndex = c.revenues.findIndex(r => r !== null && r > 0);
                if (firstActiveIndex === -1) firstActiveIndex = 0;
                
                const activeMonthsCount = 6 - firstActiveIndex;
                const avg = activeMonthsCount > 0 ? Math.floor(total / activeMonthsCount) : 0;

                // [블라인드 로직 - 시점 비교]
                // - 마지막으로 데이터가 발견된 달 찾기
                let lastActiveMonthIndex = -1;
                for (let i = 5; i >= 0; i--) {
                    if (c.revenues[i] !== null) {
                        lastActiveMonthIndex = i;
                        break;
                    }
                }

                // - 마지막 활동 달이 최신 업로드 달보다 과거라면 -> 블라인드
                // (예: 12월 파일까지 올렸는데(idx=5), 이 사람은 10월(idx=3)까지만 있고 11,12월은 null이다)
                const isBlind = (lastActiveMonthIndex !== -1) && (lastActiveMonthIndex < lastUploadedIndex);

                let note = "";
                if (isBlind) {
                    note = "블라인드 상담사"; 
                } else if (c.oldNicks.length > 0) {
                    note = `${c.oldNicks[0]} > ${c.currentNick}`;
                }

                return {
                    nick: c.currentNick,
                    category: c.category,
                    levelCat: c.levelCat,
                    level: c.level,
                    revenues: c.revenues, 
                    totalRev: total,
                    avgRev: avg,
                    joinMonth: firstActiveIndex,
                    isBlind: isBlind,      
                    specialNote: note      
                };
            }).sort((a, b) => b.totalRev - a.totalRev);

            setProcessedData(result);
            setIsProcessing(false);
        }, 100);
    };

    const handleDownload = () => {
        if (!processedData) return;
        try {
            generateSixMonthExcel(processedData, year, half, monthLabels);
        } catch (e) {
            console.error(e);
            alert("다운로드 중 오류 발생");
        }
    };

    return (
        <div className="p-4 space-y-6">
            <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow-sm border dark:border-gray-700 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                        <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className="w-20 bg-transparent text-center font-bold outline-none dark:text-white" />
                        <span className="text-sm font-bold text-gray-500 dark:text-gray-400">년</span>
                    </div>
                    <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                        <button onClick={() => setHalf('1')} className={`px-4 py-1.5 text-sm font-bold rounded-md transition ${half === '1' ? 'bg-white dark:bg-gray-600 shadow text-indigo-600 dark:text-indigo-300' : 'text-gray-500 dark:text-gray-400'}`}>상반기</button>
                        <button onClick={() => setHalf('2')} className={`px-4 py-1.5 text-sm font-bold rounded-md transition ${half === '2' ? 'bg-white dark:bg-gray-600 shadow text-indigo-600 dark:text-indigo-300' : 'text-gray-500 dark:text-gray-400'}`}>하반기</button>
                    </div>
                </div>
                
                <div className="flex gap-2">
                    <button onClick={handleReset} className="flex items-center gap-1 px-4 py-2 text-red-600 bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50 rounded-lg font-bold transition text-sm border border-transparent dark:border-red-800">
                        <Trash2 size={16}/> 초기화
                    </button>
                    <button onClick={analyzeData} className="flex items-center gap-1 px-5 py-2 text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-700 dark:hover:bg-indigo-600 rounded-lg font-bold transition shadow-sm text-sm">
                        <RefreshCw size={16} className={isProcessing ? "animate-spin" : ""}/> 데이터 병합 및 분석
                    </button>
                    {processedData && (
                        <button onClick={handleDownload} className="flex items-center gap-1 px-5 py-2 text-white bg-green-600 hover:bg-green-700 dark:bg-green-700 dark:hover:bg-green-600 rounded-lg font-bold transition shadow-sm text-sm">
                            <Download size={16}/> 엑셀 다운로드
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {monthLabels.map((label, idx) => (
                    <UploadBox 
                        key={idx} 
                        label={label} 
                        fileData={files && files[idx]} 
                        onUpload={(e) => handleUpload(e, idx)} 
                        onPaste={() => {}} 
                        color="blue"
                    />
                ))}
            </div>

            {processedData && (
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border dark:border-gray-700 overflow-hidden animate-fade-in-up">
                    <div className="p-4 border-b dark:border-gray-700 font-bold flex justify-between items-center dark:text-white">
                        <span>📊 {year}년 {half === '1' ? '상반기' : '하반기'} 매출 분석 결과 ({processedData.length}명)</span>
                        <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 font-normal">
                            <Info size={14}/>
                            <span>셀 병합이 있는 엑셀 파일도 자동으로 처리되어 정확하게 분석합니다.</span>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-center border-collapse whitespace-nowrap">
                            <thead className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                                <tr>
                                    <th className="p-3 border-r dark:border-gray-600">분야</th>
                                    <th className="p-3 border-r dark:border-gray-600">등급</th>
                                    <th className="p-3 border-r dark:border-gray-600">활동명</th>
                                    {monthLabels.map(m => <th key={m} className="p-3 border-r dark:border-gray-600 min-w-[80px]">{m}</th>)}
                                    <th className="p-3 border-r dark:border-gray-600 bg-blue-50 dark:bg-blue-900/20">평균 월매출</th>
                                    <th className="p-3 border-r dark:border-gray-600 bg-indigo-50 dark:bg-indigo-900/20">총 매출</th>
                                    <th className="p-3 bg-gray-50 dark:bg-gray-700">특이사항</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-gray-700 text-gray-800 dark:text-gray-200">
                                {processedData.map((row, idx) => {
                                    const activeRevs = row.revenues.map((v, i) => ({ val: v, idx: i })).filter(o => o.val !== null && o.val > 0);
                                    let maxIdx = -1, minIdx = -1;
                                    
                                    if (activeRevs.length > 0) {
                                        const maxVal = Math.max(...activeRevs.map(o => o.val));
                                        const minVal = Math.min(...activeRevs.map(o => o.val));
                                        maxIdx = activeRevs.find(o => o.val === maxVal)?.idx;
                                        minIdx = activeRevs.find(o => o.val === minVal)?.idx;
                                    }

                                    return (
                                        <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                                            <td className="p-3 border-r dark:border-gray-600">{row.category}</td>
                                            <td className="p-3 border-r dark:border-gray-600">{row.levelCat} {row.level}</td>
                                            <td className="p-3 border-r dark:border-gray-600 font-bold">{row.nick}</td>
                                            {row.revenues.map((rev, i) => {
                                                let cellClass = "p-3 border-r dark:border-gray-600";
                                                
                                                if (rev === null) {
                                                    return <td key={i} className={cellClass + " bg-gray-50 text-gray-300 dark:bg-gray-800 dark:text-gray-600"}>-</td>;
                                                }
                                                
                                                let displayVal = rev.toLocaleString();
                                                
                                                if (i === maxIdx) cellClass += " bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 font-bold";
                                                else if (i === minIdx) cellClass += " bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-bold";
                                                
                                                return <td key={i} className={cellClass}>{displayVal}</td>;
                                            })}
                                            <td className="p-3 border-r dark:border-gray-600 font-medium bg-blue-50/50 dark:bg-blue-900/10">{(row.avgRev || 0).toLocaleString()}</td>
                                            <td className="p-3 border-r dark:border-gray-600 font-bold bg-indigo-50/50 dark:bg-indigo-900/10">{(row.totalRev || 0).toLocaleString()}</td>
                                            <td className={`p-3 text-xs ${row.isBlind ? 'text-red-500 font-bold' : 'text-gray-500'}`}>{row.specialNote || '-'}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default SixMonthReport;