import App from '../../../components/App.jsx';

export default async function Page({ params }) {
  return <App code={(await params).code} />;
}
