// Synthetic Office packages. Never import anything from the user's home folder.
import { CFB, utils, write } from 'xlsx'

export function word(text = '3월 12일에 배포합니다.') {
  const zip = CFB.utils.cfb_new()
  const xml =
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>배포 회의</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>' +
    text +
    '</w:t></w:r>' +
    '<w:r><w:rPr><w:vanish/></w:rPr><w:t>숨긴 정보</w:t></w:r>' +
    '<w:del><w:r><w:t>삭제 정보</w:t></w:r></w:del></w:p>' +
    '<w:tbl>' +
    [
      ['담당자', '할 일'],
      ['하늘', '확인 | 승인'],
    ]
      .map(
        (row) =>
          '<w:tr>' +
          row.map((value) => '<w:tc><w:p><w:r><w:t>' + value + '</w:t></w:r></w:p></w:tc>').join('') +
          '</w:tr>',
      )
      .join('') +
    '</w:tbl></w:body></w:document>'
  CFB.utils.cfb_add(zip, 'word/document.xml', Buffer.from(xml))
  CFB.utils.cfb_add(zip, 'word/comments.xml', Buffer.from('댓글 정보'))
  return CFB.write(zip, { type: 'buffer', fileType: 'zip' })
}

export function spreadsheet(bookType = 'xlsx') {
  const book = utils.book_new()
  const sheet = utils.aoa_to_sheet([
    ['항목', '비율', '숨긴 열'],
    ['서버', 0.9],
    ['도메인', 0.1],
    ['합계', 1],
  ])
  sheet.B2.z = '0%'
  sheet.B4.f = 'SUM(B2:B3)'
  sheet['!cols'] = [{}, {}, { hidden: true }]
  if (bookType !== 'xls') {
    sheet['!rows'] = [{}, {}, { hidden: true }]
    sheet.A5 = { t: 's', v: '재계산 필요' }
    sheet.B5 = { t: 'n', f: 'B4+1' }
    sheet['!ref'] = 'A1:C5'
  }
  utils.book_append_sheet(book, sheet, '예산')
  utils.book_append_sheet(book, utils.aoa_to_sheet([['기한'], ['3월 12일']]), '일정')
  utils.book_append_sheet(book, utils.aoa_to_sheet([['숨긴 내용']]), '비공개')
  utils.book_set_sheet_visibility(book, 2, 2)
  return write(book, { type: 'buffer', bookType, cellStyles: true })
}
