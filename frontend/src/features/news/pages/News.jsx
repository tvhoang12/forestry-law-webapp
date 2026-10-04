import React, { useEffect, useMemo, useState } from "react";
import { getNews } from "../api/newsApi";
import { Link } from "react-router-dom";
import Icon from "../../../components/Icon";

const unwrap=(r)=>Array.isArray(r)?r:r?.data||r?.items||r?.results||[];
const title=(x)=>x?.title||x?.name||x?.subject||"Tin tức lâm nghiệp";
const desc=(x)=>x?.summary||x?.description||x?.content||"Thông tin cập nhật về pháp luật và hoạt động lâm nghiệp.";
const dateOf=(x)=>x?.createdAt?new Date(x.createdAt).toLocaleDateString("vi-VN"):"Mới cập nhật";
const imageOf=(x)=>x?.mediaUrl||x?.imageUrl||x?.image||"https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85";
const DEMO=[
{id:"demo-1",title:"Cập nhật chính sách và quy định mới trong lĩnh vực lâm nghiệp",summary:"Những nội dung đáng chú ý được cập nhật để hỗ trợ người dân và tổ chức tra cứu pháp luật.",createdAt:new Date().toISOString(),mediaUrl:"https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85"},
{id:"demo-2",title:"Tăng cường bảo vệ và phát triển rừng bền vững",summary:"Các định hướng mới về quản lý, bảo vệ và phát triển tài nguyên rừng.",createdAt:new Date().toISOString(),mediaUrl:"https://images.unsplash.com/photo-1511497584788-876760111969?auto=format&fit=crop&w=900&q=80"},
{id:"demo-3",title:"Hướng dẫn tra cứu văn bản pháp luật lâm nghiệp",summary:"Một số lưu ý giúp người dùng tìm kiếm và đọc văn bản pháp luật hiệu quả.",createdAt:new Date().toISOString()},
{id:"demo-4",title:"Quản lý rừng và trách nhiệm của chủ rừng",summary:"Thông tin tổng quan về trách nhiệm trong công tác quản lý và bảo vệ rừng.",createdAt:new Date().toISOString()},
{id:"demo-5",title:"Một số điểm cần lưu ý khi khai thác lâm sản",summary:"Các quy định cần tham khảo trước khi thực hiện hoạt động khai thác lâm sản.",createdAt:new Date().toISOString()},
{id:"demo-6",title:"Phòng cháy, chữa cháy rừng trong mùa khô",summary:"Khuyến nghị và quy định liên quan đến công tác phòng cháy, chữa cháy rừng.",createdAt:new Date().toISOString()},
];
export default function News(){
 const [items,setItems]=useState([]),[q,setQ]=useState(""),[loading,setLoading]=useState(true),[err,setErr]=useState("");
 useEffect(()=>{getNews().then(r=>{const a=unwrap(r);setItems(a.length?[...a,...DEMO.filter(d=>!a.some(x=>String(x.id)===String(d.id)))]:DEMO)}).catch(e=>{setErr(e.message);setItems(DEMO)}).finally(()=>setLoading(false))},[]);
 const filtered=useMemo(()=>items.filter(x=>(title(x)+" "+desc(x)).toLowerCase().includes(q.toLowerCase())),[items,q]);
 const featured=filtered[0];
 return <div className="page news-redesign"><div className="container">
   <div className="page-hero news-hero"><span className="eyebrow dark">TIN TỨC & KIẾN THỨC</span><h1>Góc nhìn pháp luật lâm nghiệp</h1><p>Cập nhật chính sách, tin tức chuyên ngành và những kiến thức đáng chú ý trong lĩnh vực lâm nghiệp.</p></div>
   <div className="news-toolbar"><div className="searchbar"><Icon name="search" size={18}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Tìm kiếm tin tức..."/><kbd>⌘ K</kbd></div><div className="news-count">{filtered.length} bài viết</div></div>
   {err&&<div className="alert error">{err}</div>}
   {loading?<div className="news-feature-skeleton"/>:filtered.length?<><section className="news-feature"><Link to={`/news/${featured.id}`} className="news-feature-image" style={{backgroundImage:`url(${imageOf(featured)})`}}><span className="feature-tag">NỔI BẬT</span></Link><div className="news-feature-copy"><span className="eyebrow dark">PHÁP LUẬT · {dateOf(featured)}</span><h2><Link to={`/news/${featured.id}`}>{title(featured)}</Link></h2><p>{desc(featured).slice(0,320)}</p><Link className="feature-link" to={`/news/${featured.id}`}>Đọc bài viết <Icon name="arrow" size={15}/></Link></div></section>
   <div className="news-section-label"><span>BÀI VIẾT MỚI</span><i/></div><div className="news-editorial-grid">{filtered.slice(1).map((n,i)=><article className="editorial-card" key={n.id||i}><Link to={`/news/${n.id}`} className="editorial-image" style={{backgroundImage:`url(${imageOf(n)})`}}><span>0{String(i+1).padStart(2,"0")}</span></Link><div className="editorial-body"><small>{dateOf(n)}</small><h3><Link to={`/news/${n.id}`}>{title(n)}</Link></h3><p>{desc(n).slice(0,150)}</p><Link className="editorial-link" to={`/news/${n.id}`}>Xem chi tiết →</Link></div></article>)}</div></>:<div className="empty">Không tìm thấy tin phù hợp.</div>}
 </div></div>
}
