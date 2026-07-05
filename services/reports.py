import csv
import io
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors

def generate_csv_report(records: list) -> str:
    """
    Generates a CSV report string from attendance records.
    Each record in records should be a dict or database-like object.
    """
    output = io.StringIO()
    writer = csv.writer(output)
    
    # Write headers
    writer.writerow([
        "Date", "Time", "Student Name", "Roll Number", 
        "Department", "Subject", "Status", "Confidence", "Location"
    ])
    
    for r in records:
        writer.writerow([
            r.get("date"),
            r.get("time"),
            r.get("student_name"),
            r.get("roll_number"),
            r.get("department"),
            r.get("subject") or "N/A",
            r.get("status"),
            f"{r.get('confidence'):.2f}%",
            r.get("location") or "N/A"
        ])
        
    return output.getvalue()

def generate_excel_report(records: list) -> io.BytesIO:
    """
    Generates an styled Excel sheet in-memory.
    """
    wb = Workbook()
    ws = wb.active
    ws.title = "Attendance Report"
    
    # Enable grid lines
    ws.views.sheetView[0].showGridLines = True
    
    # Title row
    ws.merge_cells("A1:I1")
    ws["A1"] = "Face Recognition Attendance Report"
    title_font = Font(name="Segoe UI", size=16, bold=True, color="FFFFFF")
    title_fill = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid")
    ws["A1"].font = title_font
    ws["A1"].fill = title_fill
    ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 40
    
    # Header row
    headers = [
        "Date", "Time", "Student Name", "Roll Number", 
        "Department", "Subject", "Status", "Confidence", "Location"
    ]
    ws.append(headers)
    header_row_idx = 2
    ws.row_dimensions[header_row_idx].height = 25
    
    header_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="2F5597", end_color="2F5597", fill_type="solid")
    header_align = Alignment(horizontal="center", vertical="center")
    
    for col_num in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row_idx, column=col_num)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_align
        
    # Styles for records
    font_data = Font(name="Segoe UI", size=10)
    border_side = Side(border_style="thin", color="D9D9D9")
    border_data = Border(left=border_side, right=border_side, top=border_side, bottom=border_side)
    
    status_present_fill = PatternFill(start_color="E2EFDA", end_color="E2EFDA", fill_type="solid") # soft green
    status_late_fill = PatternFill(start_color="FFF2CC", end_color="FFF2CC", fill_type="solid")    # soft yellow
    
    for row_num, r in enumerate(records, start=3):
        ws.row_dimensions[row_num].height = 20
        row_data = [
            r.get("date"),
            r.get("time"),
            r.get("student_name"),
            r.get("roll_number"),
            r.get("department"),
            r.get("subject") or "N/A",
            r.get("status").capitalize(),
            f"{r.get('confidence'):.2f}%",
            r.get("location") or "N/A"
        ]
        
        for col_num, val in enumerate(row_data, start=1):
            cell = ws.cell(row=row_num, column=col_num, value=val)
            cell.font = font_data
            cell.border = border_data
            
            # Alignments
            if col_num in [1, 2, 4, 7, 8]:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")
                
            # Highlight status
            if col_num == 7:
                if val.lower() == "present":
                    cell.fill = status_present_fill
                elif val.lower() == "late":
                    cell.fill = status_late_fill
                    
    # Auto-fit column widths
    for col in ws.columns:
        max_len = 0
        for cell in col:
            if cell.row == 1:
                continue
            if cell.value:
                max_len = max(max_len, len(str(cell.value)))
        col_letter = col[0].column_letter
        ws.column_dimensions[col_letter].width = max(max_len + 3, 12)
        
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output

def generate_pdf_report(records: list) -> io.BytesIO:
    """
    Generates a stylized PDF report in-memory using ReportLab.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )
    
    elements = []
    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle(
        'DocTitle',
        parent=styles['Heading1'],
        fontName='Helvetica-Bold',
        fontSize=20,
        textColor=colors.HexColor('#1F4E79'),
        spaceAfter=15,
        alignment=1 # Center
    )
    
    body_style = ParagraphStyle(
        'TableBody',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        textColor=colors.HexColor('#333333')
    )
    
    header_style = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        textColor=colors.white
    )
    
    # Title
    elements.append(Paragraph("Attendance Report Log", title_style))
    elements.append(Paragraph(f"Generated on: {datetime.date.today().strftime('%B %d, %Y')}", styles['Normal']))
    elements.append(Spacer(1, 15))
    
    # Table headers
    headers = [
        Paragraph("Date", header_style),
        Paragraph("Time", header_style),
        Paragraph("Student Name", header_style),
        Paragraph("Roll No", header_style),
        Paragraph("Department", header_style),
        Paragraph("Subject", header_style),
        Paragraph("Status", header_style),
        Paragraph("Conf.", header_style)
    ]
    
    table_data = [headers]
    
    for r in records:
        status_text = r.get("status").capitalize()
        status_color = "#2E7D32" if status_text.lower() == "present" else "#E65100"
        
        status_para_style = ParagraphStyle(
            'StatusStyle',
            parent=body_style,
            fontName='Helvetica-Bold',
            textColor=colors.HexColor(status_color)
        )
        
        row = [
            Paragraph(str(r.get("date")), body_style),
            Paragraph(str(r.get("time")), body_style),
            Paragraph(r.get("student_name"), body_style),
            Paragraph(r.get("roll_number"), body_style),
            Paragraph(r.get("department"), body_style),
            Paragraph(r.get("subject") or "N/A", body_style),
            Paragraph(status_text, status_para_style),
            Paragraph(f"{r.get('confidence'):.1f}%", body_style)
        ]
        table_data.append(row)
        
    # Column widths (Total width is 540 for letter size with 36 margins)
    col_widths = [55, 45, 110, 60, 95, 75, 55, 45]
    
    t = Table(table_data, colWidths=col_widths, repeatRows=1)
    
    # Table styling
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2F5597')),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
        ('TOPPADDING', (0, 0), (-1, 0), 8),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#D9D9D9')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F2F2F2')]),
        ('TOPPADDING', (0, 1), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 5),
    ]))
    
    elements.append(t)
    
    # Build Document
    doc.build(elements)
    buffer.seek(0)
    return buffer
