import { Card } from '@ui/Card';
import { requirePagePermission } from '@security/rbac-guard';
import {
  getNextQrCodeNo,
  listQrCodes,
  listQrDesignTemplates,
} from '@modules/qrcode/services/qrcode.service';
import { QrcodeHistoryWorkspace } from '@modules/qrcode/components/QrcodeHistoryWorkspace';

export default async function QrcodeCreatePage() {
  const guard = await requirePagePermission({
    moduleId: 'qrcode',
    pagePath: '/qrcode/create',
    action: 'read',
  });

  if (!guard.authorized) {
    return (
      <Card title="Akses Terbatas">
        <p className="text-xs text-danger">{guard.reason}</p>
      </Card>
    );
  }

  const [qrCodes, nextQrCodeNo, templates] = await Promise.all([
    listQrCodes({ limit: 300 }),
    getNextQrCodeNo(),
    listQrDesignTemplates(),
  ]);

  return (
    <QrcodeHistoryWorkspace
      initialQrCodes={qrCodes}
      suggestedNextNo={nextQrCodeNo}
      templates={templates}
      permissions={guard.permissions}
    />
  );
}
