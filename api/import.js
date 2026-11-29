export default function handler(req,res){res.setHeader('Cache-Control','no-store');return res.status(410).json({error:'공용 코드 등록은 종료되었습니다. 관리자 페이지를 이용하세요.'});}
