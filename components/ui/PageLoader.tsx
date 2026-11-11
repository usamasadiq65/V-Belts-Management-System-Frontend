interface PageLoaderProps {
    loading: boolean;
}

export default function PageLoader({ loading }: PageLoaderProps) {
    if (!loading) return null;
    return (
        <div className="page-loader-overlay">
            <div className="page-loader-box">
                <div className="page-loader-spinner" />
                <p className="page-loader-text">Loading...</p>
            </div>
        </div>
    );
}
